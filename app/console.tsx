"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useAuth } from "@clerk/nextjs";
import {
  assessByFile,
  assessByUrl,
  getEvalSummary,
  listAssessments,
  listEvents,
  setHumanLabel,
  type AssessmentRow,
  type EvalSummary,
  type PipelineEvent,
} from "@/lib/api";
import { stageStatuses, toHops, type RunPhase } from "@/lib/pipeline";
import { fromResult, fromRow, type ViewRun } from "@/lib/run";
import { AssessmentPanel } from "./assessment-panel";
import { EnhancementPanel } from "./enhancement-panel";
import { EvalPanel } from "./eval-panel";
import { HopTimeline } from "./hop-timeline";
import { PipelineGraph } from "./pipeline-graph";
import { RunHistory } from "./run-history";
import { SourcePanel, type RunInput } from "./source-panel";

/** How often the hop log is re-read while a run is in flight. */
const POLL_MS = 1500;

type HumanLabel = "ENHANCE" | "KEEP";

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
        // The panel says so; the next run or label retries.
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [initialSummary, getToken]);

  async function start(input: RunInput) {
    const runId = crypto.randomUUID();

    setPhase("running");
    setError(null);
    setEvents([]);
    setRun(null);
    startPolling(runId);

    try {
      const token = await getToken();
      const result =
        input.kind === "url"
          ? await assessByUrl(token, input.imageUrl, runId)
          : await assessByFile(token, input.file, runId);

      stopPolling();
      const view = fromResult(result, input.kind, input.preview, input.title, null);
      setRun(view);
      setPhase("finished");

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
    <div className="mx-auto flex w-full max-w-[1400px] flex-col gap-5 px-5 py-6 sm:px-8">
      <Coverage />

      <PipelineGraph
        statuses={statuses}
        hops={hops}
        result={run?.result ?? null}
        summary={summary}
      />

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="flex min-w-0 flex-col gap-5">
          <SourcePanel running={phase === "running"} onRun={start} />

          {error && (
            <p className="rounded-xl border border-fail/40 bg-fail/[.06] px-4 py-3 text-sm text-fail">
              {error}
            </p>
          )}

          {run && (
            <RunHeader
              run={run}
              pending={labelPending}
              onLabel={(next) => label(run.runId, next)}
            />
          )}
          {run && <AssessmentPanel run={run} />}
          {run && <EnhancementPanel run={run} />}

          {!run && phase === "running" && (
            <p className="rounded-xl border border-dashed border-line-soft px-4 py-10 text-center text-sm text-faint">
              Running. The graph and the hop log follow the server as each node
              reports — a run that enters the retry loop can take a minute.
            </p>
          )}

          {!run && phase !== "running" && (
            <p className="rounded-xl border border-dashed border-line-soft px-4 py-10 text-center text-sm text-faint">
              Run an image, or pick one of your earlier runs, to fill the graph.
            </p>
          )}
        </div>

        <div className="flex min-w-0 flex-col gap-5 lg:sticky lg:top-[73px] lg:max-h-[calc(100vh-97px)]">
          <RunHistory
            rows={history}
            activeRunId={run?.runId ?? null}
            loading={historyLoading}
            onSelect={select}
          />
          <div className="flex min-h-0 flex-1 flex-col">
            <HopTimeline hops={hops} loading={eventsLoading} />
          </div>
        </div>
      </div>

      <EvalPanel summary={summary} loading={summaryLoading} />
    </div>
  );
}

/** What each half of the loop does, in the order a photo meets it. */
function Coverage() {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <div className="rounded-xl border border-line bg-panel p-4">
        <p className="flex items-center gap-2 text-xs font-semibold">
          <span className="size-1.5 rounded-full bg-keep" />
          Pass 1 — decide
        </p>
        <p className="mt-1.5 text-[13px] leading-5 text-muted">
          The quality agent scores the photo, a confidence gate at 0.6 holds
          unsure calls for a person, the router dispatches, and the prompting
          agent writes structured edit instructions. Every hop is logged.
        </p>
      </div>
      <div className="rounded-xl border border-line bg-panel p-4">
        <p className="flex items-center gap-2 text-xs font-semibold">
          <span className="size-1.5 rounded-full bg-brand" />
          Pass 2 — act, judge, score
        </p>
        <p className="mt-1.5 text-[13px] leading-5 text-muted">
          The enhancer generates a candidate, an LLM judge scores it against
          the original, and a failed verdict feeds back into the prompt for up
          to k attempts. Only a candidate that clears every threshold and the
          final check is published. pass@k and a confusion matrix against your
          labels score the loop across runs.
        </p>
      </div>
    </div>
  );
}

function RunHeader({
  run,
  pending,
  onLabel,
}: {
  run: ViewRun;
  pending: boolean;
  onLabel: (label: HumanLabel | null) => void;
}) {
  const agent = run.result?.label ?? null;

  return (
    <section className="flex flex-wrap items-center gap-4 rounded-xl border border-line bg-panel p-4">
      {run.preview ? (
        // Remote merchant URLs and local blobs both land here; next/image would
        // need remotePatterns for every host a user pastes.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={run.preview}
          alt=""
          className="size-16 shrink-0 rounded-lg border border-line object-cover"
        />
      ) : (
        <span className="grid size-16 shrink-0 place-items-center rounded-lg border border-dashed border-line text-[10px] text-faint">
          no preview
        </span>
      )}
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium">{run.title}</p>
        <p className="truncate font-mono text-[11px] text-faint">
          run {run.runId}
        </p>
      </div>

      {/* Only a run with an agent decision can be scored against a label. */}
      {agent && (
        <div className="flex flex-col items-end gap-1.5">
          <div className="flex items-center gap-2">
            <span className="text-[11px] text-faint">Human label</span>
            <div className="flex rounded-lg border border-line p-0.5 text-[11px]">
              {(["ENHANCE", "KEEP"] as const).map((value) => {
                const active = run.humanLabel === value;
                return (
                  <button
                    key={value}
                    type="button"
                    disabled={pending}
                    aria-pressed={active}
                    title={
                      active
                        ? "Click again to clear the label"
                        : `Mark that this photo should be ${value === "ENHANCE" ? "enhanced" : "kept"}`
                    }
                    onClick={() => onLabel(active ? null : value)}
                    className={`rounded-md px-2.5 py-1 font-semibold tracking-wide transition-colors disabled:opacity-50 ${
                      active
                        ? value === "ENHANCE"
                          ? "bg-enhance/15 text-enhance"
                          : "bg-keep/15 text-keep"
                        : "text-faint hover:text-muted"
                    }`}
                  >
                    {value}
                  </button>
                );
              })}
            </div>
          </div>
          <p className="font-mono text-[10px] text-faint">
            {run.humanLabel === null ? (
              "unlabelled · not in the confusion matrix"
            ) : run.humanLabel === agent ? (
              <span className="text-keep">agrees with the agent</span>
            ) : (
              <span className="text-fail">
                disagrees · agent said {agent}
              </span>
            )}
          </p>
        </div>
      )}
    </section>
  );
}
