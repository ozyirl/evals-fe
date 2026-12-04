"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useAuth } from "@clerk/nextjs";
import {
  assessByFile,
  assessByUrl,
  getEvalSummary,
  listAssessments,
  listDeciders,
  listEvents,
  setHumanLabel,
  type AssessmentRow,
  type Decider,
  type EvalSummary,
  type PipelineEvent,
} from "@/lib/api";
import { stageStatuses, toHops, type RunPhase } from "@/lib/pipeline";
import { fromResult, fromRow, type ViewRun } from "@/lib/run";
import { EvalPanel } from "./eval-panel";
import { Sheet } from "./eval-sheet";
import { PipelineGraph } from "./pipeline-graph";
import { RunDetail, type HumanLabel, type RunTab } from "./run-detail";
import { RunHistory } from "./run-history";
import { SourcePanel, type RunInput } from "./source-panel";

/** How often the hop log is re-read while a run is in flight. */
const POLL_MS = 1500;

export function Console({
  initialRuns,
  initialSummary,
}: {
  initialRuns: AssessmentRow[];
  initialSummary: EvalSummary | null;
}) {
  const { getToken } = useAuth();
  const [run, setRun] = useState<ViewRun | null>(null);
  const [events, setEvents] = useState<PipelineEvent[]>([]);
  const [phase, setPhase] = useState<RunPhase>("idle");
  const [error, setError] = useState<string | null>(null);
  const [history, setHistory] = useState<AssessmentRow[]>(initialRuns);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [eventsLoading, setEventsLoading] = useState(false);
  const [summary, setSummary] = useState<EvalSummary | null>(initialSummary);
  const [summaryLoading, setSummaryLoading] = useState(false);
  const [labelPending, setLabelPending] = useState(false);
  const [tab, setTab] = useState<RunTab>("decision");
  const [evalOpen, setEvalOpen] = useState(false);
  const [decider, setDecider] = useState<Decider>("gemini");
  const [deciders, setDeciders] = useState<Decider[]>(["gemini"]);
  // The live poll for the run in flight; flipping `cancelled` ends its loop.
  const poll = useRef<{ cancelled: boolean } | null>(null);

  // The token read is awaited before any setState so the mount effect below
  // never schedules a cascading render synchronously.
  const refreshHistory = useCallback(async (): Promise<AssessmentRow[]> => {
    const token = await getToken();
    setHistoryLoading(true);
    try {
      const rows = await listAssessments(token);
      setHistory(rows);
      return rows;
    } catch {
      return [];
    } finally {
      setHistoryLoading(false);
    }
  }, [getToken]);

  const refreshSummary = useCallback(async () => {
    const token = await getToken();
    setSummaryLoading(true);
    try {
      setSummary(await getEvalSummary(token));
    } catch {
      // Keep whatever was last shown; a stale cohort beats a blank one.
    } finally {
      setSummaryLoading(false);
    }
  }, [getToken]);

  const loadEvents = useCallback(
    async (runId: string) => {
      const token = await getToken();
      setEventsLoading(true);
      try {
        setEvents(await listEvents(token, runId));
      } catch {
        setEvents([]);
      } finally {
        setEventsLoading(false);
      }
    },
    [getToken],
  );

  const stopPolling = useCallback(() => {
    if (poll.current) poll.current.cancelled = true;
    poll.current = null;
  }, []);

  /**
   * Re-reads the run's hops until told to stop, so the graph follows the
   * server instead of guessing. The run id is minted here, which is what makes
   * the log addressable before the request returns.
   */
  const startPolling = useCallback(
    (runId: string) => {
      stopPolling();
      const handle = { cancelled: false };
      poll.current = handle;

      void (async () => {
        while (!handle.cancelled) {
          await new Promise((resolve) => setTimeout(resolve, POLL_MS));
          if (handle.cancelled) return;
          try {
            const next = await listEvents(await getToken(), runId);
            if (!handle.cancelled) setEvents(next);
          } catch {
            // A missed poll costs one tick; the final read happens regardless.
          }
        }
      })();
    },
    [getToken, stopPolling],
  );

  useEffect(() => stopPolling, [stopPolling]);

  // The summary normally arrives with the page; this covers a server render
  // that could not reach the API.
  useEffect(() => {
    if (initialSummary !== null) return;
    let active = true;
    const load = async () => {
      try {
        const next = await getEvalSummary(await getToken());
        if (active) setSummary(next);
      } catch {
        // The eval report says so; the next run or label retries.
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [initialSummary, getToken]);

  // An older or keyless server lists Gemini only; the switch then offers nothing else.
  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const { available } = await listDeciders(await getToken());
        if (active) setDeciders(available);
      } catch {
        // Gemini alone still works.
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [getToken]);

  async function start(input: RunInput) {
    const runId = crypto.randomUUID();

    setPhase("running");
    setError(null);
    setEvents([]);
    setRun(null);
    // While the run is in flight the hop log is the only thing with content.
    setTab("hops");
    startPolling(runId);

    try {
      const token = await getToken();
      const result =
        input.kind === "url"
          ? await assessByUrl(token, input.imageUrl, runId, decider)
          : await assessByFile(token, input.file, runId, decider);

      stopPolling();
      const view = fromResult(result, input.kind, input.preview, input.title, null);
      setRun(view);
      setPhase("finished");
      setTab("decision");

      const [rows] = await Promise.all([
        refreshHistory(),
        loadEvents(result.runId),
        refreshSummary(),
      ]);

      // The row carries the model and the server-measured latency, which the
      // response itself does not return.
      const row = rows.find((candidate) => candidate.id === result.runId);
      if (row) {
        setRun({
          ...view,
          model: row.model,
          latencyMs: row.latencyMs,
          createdAt: row.createdAt,
          humanLabel: row.humanLabel ?? null,
        });
      }
    } catch (caught) {
      stopPolling();
      setError(caught instanceof Error ? caught.message : "Something went wrong");
      setPhase("finished");

      // A failed run is still persisted under the id minted above, so surface
      // its row and hops rather than leaving the graph blank.
      const [rows] = await Promise.all([
        refreshHistory(),
        loadEvents(runId),
        refreshSummary(),
      ]);
      const failed = rows.find((row) => row.id === runId);
      if (failed) setRun({ ...fromRow(failed), preview: input.preview });
    }
  }

  async function select(row: AssessmentRow) {
    // The view belongs to the run in flight until it lands.
    if (phase === "running") return;
    setPhase("finished");
    setError(null);
    setRun(fromRow(row));
    await loadEvents(row.id);
  }

  /** Records what a person says the decision should have been; `null` clears it. */
  async function label(runId: string, next: HumanLabel | null) {
    setLabelPending(true);
    setError(null);
    try {
      const row = await setHumanLabel(await getToken(), runId, next);
      setHistory((rows) =>
        rows.map((existing) =>
          existing.id === runId
            ? { ...existing, ...row, humanLabel: next }
            : existing,
        ),
      );
      setRun((current) =>
        current?.runId === runId ? { ...current, humanLabel: next } : current,
      );
      await refreshSummary();
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : "Could not save the label",
      );
    } finally {
      setLabelPending(false);
    }
  }

  const hops = useMemo(() => toHops(events), [events]);
  const statuses = useMemo(
    () =>
      stageStatuses(
        hops,
        phase,
        summary && {
          cohort: summary.passAtK.cohort,
          labelled: summary.confusion.labelled,
        },
      ),
    [hops, phase, summary],
  );

  return (
    <>
      {/* From xl the console fits the viewport and each panel scrolls inside;
          below it the columns stack and the page scrolls. */}
      <div className="mx-auto grid w-full max-w-[1600px] flex-1 gap-3 p-3 xl:h-[calc(100dvh-44px)] xl:flex-none xl:grid-cols-[300px_minmax(0,1fr)] xl:grid-rows-[minmax(0,1fr)]">
        <div className="flex min-h-0 min-w-0 flex-col gap-3">
          <SourcePanel
            index={1}
            running={phase === "running"}
            onRun={start}
            decider={decider}
            deciders={deciders}
            onDecider={setDecider}
          />
          <RunHistory
            index={2}
            className="h-[360px] xl:h-auto xl:flex-1"
            rows={history}
            activeRunId={run?.runId ?? null}
            loading={historyLoading}
            onSelect={select}
          />
        </div>

        <div className="flex min-h-0 min-w-0 flex-col gap-3">
          <PipelineGraph
            index={3}
            className="shrink-0"
            statuses={statuses}
            hops={hops}
            result={run?.result ?? null}
            summary={summary}
            onOpenEval={() => setEvalOpen(true)}
          />
          <RunDetail
            index={4}
            className="h-[560px] xl:h-auto xl:flex-1"
            run={run}
            phase={phase}
            hops={hops}
            eventsLoading={eventsLoading}
            error={error}
            tab={tab}
            onTab={setTab}
            labelPending={labelPending}
            onLabel={(next) => run && label(run.runId, next)}
          />
        </div>
      </div>

      <Sheet
        open={evalOpen}
        onClose={() => setEvalOpen(false)}
        title="Eval report"
        index={5}
        label="Eval"
      >
        <EvalPanel summary={summary} loading={summaryLoading} />
      </Sheet>
    </>
  );
}
