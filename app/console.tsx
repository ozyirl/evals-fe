"use client";

import { useCallback, useMemo, useState } from "react";
import { useAuth } from "@clerk/nextjs";
import {
  assessByFile,
  assessByUrl,
  listAssessments,
  listEvents,
  type AssessmentRow,
  type PipelineEvent,
} from "@/lib/api";
import { stageStatuses, toHops, type RunPhase } from "@/lib/pipeline";
import { fromResult, fromRow, type ViewRun } from "@/lib/run";
import { AssessmentPanel } from "./assessment-panel";
import { HopTimeline } from "./hop-timeline";
import { PipelineGraph } from "./pipeline-graph";
import { RunHistory } from "./run-history";
import { SourcePanel, type RunInput } from "./source-panel";

export function Console({ initialRuns }: { initialRuns: AssessmentRow[] }) {
  const { getToken } = useAuth();
  const [run, setRun] = useState<ViewRun | null>(null);
  const [events, setEvents] = useState<PipelineEvent[]>([]);
  const [phase, setPhase] = useState<RunPhase>("idle");
  const [error, setError] = useState<string | null>(null);
  const [history, setHistory] = useState<AssessmentRow[]>(initialRuns);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [eventsLoading, setEventsLoading] = useState(false);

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

  async function start(input: RunInput) {
    setPhase("running");
    setError(null);
    setEvents([]);
    setRun(null);

    try {
      const token = await getToken();
      const result =
        input.kind === "url"
          ? await assessByUrl(token, input.imageUrl)
          : await assessByFile(token, input.file);

      const view = fromResult(result, input.kind, input.preview, input.title, null);
      setRun(view);
      setPhase("finished");

      const [rows] = await Promise.all([
        refreshHistory(),
        loadEvents(result.runId),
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
        });
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Something went wrong");
      setPhase("finished");

      // A failed run is still persisted, so surface its hops rather than
      // leaving the graph blank.
      const rows = await refreshHistory();
      const failed = rows.find((row) => row.status === "failed");
      if (failed) {
        setRun({ ...fromRow(failed), preview: input.preview });
        await loadEvents(failed.id);
      }
    }
  }

  async function select(row: AssessmentRow) {
    setPhase("finished");
    setError(null);
    setRun(fromRow(row));
    await loadEvents(row.id);
  }

  const hops = useMemo(() => toHops(events), [events]);
  const statuses = useMemo(() => stageStatuses(hops, phase), [hops, phase]);

  return (
    <div className="mx-auto flex w-full max-w-[1400px] flex-col gap-5 px-5 py-6 sm:px-8">
      <Coverage />

      <PipelineGraph
        statuses={statuses}
        hops={hops}
        result={run?.result ?? null}
      />

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="flex min-w-0 flex-col gap-5">
          <SourcePanel running={phase === "running"} onRun={start} />

          {error && (
            <p className="rounded-xl border border-fail/40 bg-fail/[.06] px-4 py-3 text-sm text-fail">
              {error}
            </p>
          )}

          {run && <RunHeader run={run} />}
          {run && <AssessmentPanel run={run} />}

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
    </div>
  );
}

/** States plainly which half of the design runs and which half does not. */
function Coverage() {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <div className="rounded-xl border border-line bg-panel p-4">
        <p className="flex items-center gap-2 text-xs font-semibold">
          <span className="size-1.5 rounded-full bg-keep" />
          Built and running
        </p>
        <p className="mt-1.5 text-[13px] leading-5 text-muted">
          Quality agent scores the photo, a confidence gate at 0.6 decides
          auto-label or human review, the router dispatches, and the prompting
          agent writes structured edit instructions. Every hop is logged.
        </p>
      </div>
      <div className="rounded-xl border border-dashed border-line-soft p-4">
        <p className="flex items-center gap-2 text-xs font-semibold text-muted">
          <span className="size-1.5 rounded-full ring-1 ring-faint" />
          Designed, not built
        </p>
        <p className="mt-1.5 text-[13px] leading-5 text-faint">
          The second pass — generate the image, LLM QA it, retry on a fail, post-process
          and publish — and the eval layer on top of it: pass@k over k
          iterations, and a confusion matrix against human labels.
        </p>
      </div>
    </div>
  );
}

function RunHeader({ run }: { run: ViewRun }) {
  return (
    <section className="flex items-center gap-4 rounded-xl border border-line bg-panel p-4">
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
      <div className="min-w-0">
        <p className="truncate text-sm font-medium">{run.title}</p>
        <p className="truncate font-mono text-[11px] text-faint">
          run {run.runId}
        </p>
      </div>
    </section>
  );
}
