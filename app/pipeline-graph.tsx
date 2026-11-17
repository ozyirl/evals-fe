"use client";

import type { EvalSummary, FinalCheck, ImageQaResult } from "@/lib/api";
import {
  formatMs,
  gateBranch,
  hopIteration,
  hopsForStage,
  STAGES,
  type Hop,
  type Stage,
  type StageStatus,
} from "@/lib/pipeline";
import type { RunResult } from "@/lib/run";

const STATUS_STYLE: Record<
  StageStatus,
  { card: string; dot: string; title: string }
> = {
  idle: {
    card: "border-line bg-panel",
    dot: "bg-faint",
    title: "text-muted",
  },
  running: {
    card: "border-brand/50 bg-brand/[.06]",
    dot: "bg-brand node-running",
    title: "text-text",
  },
  done: {
    card: "border-line bg-raised",
    dot: "bg-keep",
    title: "text-text",
  },
  skipped: {
    card: "border-dashed border-line-soft bg-panel",
    dot: "bg-line",
    title: "text-faint",
  },
  failed: {
    card: "border-fail/60 bg-fail/[.07]",
    dot: "bg-fail",
    title: "text-text",
  },
  unbuilt: {
    card: "border-dashed border-line-soft bg-transparent",
    dot: "bg-transparent ring-1 ring-faint",
    title: "text-faint",
  },
};

const STATUS_TEXT: Record<StageStatus, string> = {
  idle: "idle",
  running: "running",
  done: "",
  skipped: "skipped",
  failed: "failed",
  unbuilt: "not built",
};

const LANES = [
  {
    pass: "first" as const,
    label: "Pass 1",
    note: "assess, gate, route, plan",
  },
  {
    pass: "second" as const,
    label: "Pass 2",
    note: "generate, judge, retry, publish",
  },
  {
    pass: "eval" as const,
    label: "Eval layer",
    note: "across your runs, not per run",
  },
];

/**
 * The graph the server executes, with the cohort metrics that sit on top of
 * it. Stages take their status from logged hops, so nothing here is animated
 * on a guess.
 */
export function PipelineGraph({
  statuses,
  hops,
  result,
  summary = null,
}: {
  statuses: Record<string, StageStatus>;
  hops: Hop[];
  result: RunResult | null;
  summary?: EvalSummary | null;
}) {
  const branch = gateBranch(hops);

  return (
    <section className="rounded-xl border border-line bg-panel">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3">
        <div>
          <h2 className="text-sm font-semibold">Execution graph</h2>
          <p className="text-xs text-faint">
            LangGraph nodes, coloured from the run&apos;s own pipeline events.
          </p>
        </div>
        <Legend />
      </div>

      <div className="flex flex-col divide-y divide-line-soft">
        {LANES.map((lane) => (
          <div key={lane.pass} className="px-4 py-4">
            <div className="mb-3 flex items-baseline gap-2">
              <span className="text-xs font-semibold tracking-wide uppercase">
                {lane.label}
              </span>
              <span className="text-xs text-faint">{lane.note}</span>
            </div>
            <div className="thin-scroll -mx-1 flex items-stretch gap-1 overflow-x-auto px-1 pb-2">
              {STAGES.filter((stage) => stage.pass === lane.pass).map(
                (stage, index, lanes) => (
                  <div key={stage.key} className="flex items-stretch">
                    <Node
                      stage={stage}
                      status={statuses[stage.key] ?? "idle"}
                      note={stageNote(stage, hops, branch, result, summary)}
                      latency={stageLatency(hopsForStage(hops, stage))}
                    />
                    {index < lanes.length - 1 && <Connector />}
                  </div>
                ),
              )}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

function Node({
  stage,
  status,
  note,
  latency,
}: {
  stage: Stage;
  status: StageStatus;
  note: string | null;
  latency: string | null;
}) {
  const style = STATUS_STYLE[status];
  const badge = STATUS_TEXT[status];

  return (
    <article
      className={`flex w-[196px] shrink-0 flex-col gap-2 rounded-lg border p-3 ${style.card}`}
      title={stage.detail}
    >
      <div className="flex items-center gap-2">
        <span className={`size-1.5 shrink-0 rounded-full ${style.dot}`} />
        <span
          className={`truncate text-[13px] font-medium ${style.title}`}
        >
          {stage.title}
        </span>
      </div>

      <p className="line-clamp-2 text-[11px] leading-4 text-faint">
        {stage.detail}
      </p>

      <div className="mt-auto flex flex-wrap items-center gap-1.5 text-[10px]">
        {stage.agent && (
          <span className="rounded border border-line px-1.5 py-0.5 font-mono text-muted">
            {stage.agent}
          </span>
        )}
        {latency && (
          <span className="rounded bg-line-soft px-1.5 py-0.5 font-mono text-muted">
            {latency}
          </span>
        )}
        {badge && (
          <span className="rounded px-1.5 py-0.5 font-mono text-faint">
            {badge}
          </span>
        )}
      </div>

      {note && (
        <p className="truncate border-t border-line-soft pt-2 font-mono text-[10px] text-muted">
          {note}
        </p>
      )}
    </article>
  );
}

function Connector() {
  return (
    <div
      aria-hidden
      className="flex w-5 shrink-0 items-center justify-center text-faint"
    >
      <svg viewBox="0 0 16 8" className="w-4" fill="none" stroke="currentColor">
        <path d="M0 4h13M10 1l3 3-3 3" strokeWidth="1" />
      </svg>
    </div>
  );
}

function Legend() {
  const items = [
    ["bg-keep", "ran"],
    ["bg-brand", "running"],
    ["bg-fail", "failed"],
    ["bg-line", "skipped branch"],
    ["bg-faint", "idle"],
  ] as const;

  return (
    <ul className="flex flex-wrap items-center gap-3 text-[11px] text-faint">
      {items.map(([dot, label]) => (
        <li key={label} className="flex items-center gap-1.5">
          <span className={`size-1.5 rounded-full ${dot}`} />
          {label}
        </li>
      ))}
    </ul>
  );
}

/**
 * Time spent in a stage. A loop stage ran once per attempt, so its hops are
 * summed and the count is shown alongside.
 */
function stageLatency(own: Hop[]): string | null {
  const timed = own.filter(
    (hop) => hop.latencyMs !== null && hop.latencyMs !== undefined,
  );
  if (timed.length === 0) return null;
  const total = timed.reduce((sum, hop) => sum + (hop.latencyMs ?? 0), 0);
  return timed.length > 1 ? `${formatMs(total)} ×${timed.length}` : formatMs(total);
}

function metadataOf<T>(hop: Hop | undefined, key: string): T | null {
  const value = hop?.metadata[key];
  return value && typeof value === "object" ? (value as T) : null;
}

function percent(rate: number): string {
  return `${Math.round(rate * 100)}%`;
}

/** The one line of run-specific evidence a node earns once it has executed. */
function stageNote(
  stage: Stage,
  hops: Hop[],
  branch: "label" | "flag_for_review" | null,
  result: RunResult | null,
  summary: EvalSummary | null,
): string | null {
  const own = hopsForStage(hops, stage);
  const latest = own[own.length - 1];
  const enhancement = result?.enhancement ?? null;

  switch (stage.key) {
    case "resolve": {
      const meta = latest?.metadata;
      if (!meta) return null;
      const type = String(meta.mimeType ?? "").replace("image/", "");
      const size = Number(meta.byteSize ?? 0);
      if (!type && !size) return null;
      return `${type || "image"} · ${Math.round(size / 1024)} KB`;
    }
    case "assess":
      return result
        ? `${result.assessment.decision} · ${Math.round(
            result.assessment.confidence * 100,
          )}% conf`
        : null;
    case "gate":
      if (!branch) return null;
      return branch === "flag_for_review" ? "flagged for human" : "auto-labelled";
    case "route":
      return result ? `→ ${result.destination}` : null;
    case "prompt": {
      const edits = result?.enhancementPrompt?.edits.length;
      return edits ? `${edits} edit${edits === 1 ? "" : "s"}` : null;
    }
    case "persist":
      return latest ? "row + hops written" : null;
    case "generate": {
      const attempt =
        (latest && hopIteration(latest)) ||
        enhancement?.attempts.length ||
        own.length;
      if (!attempt) return null;
      const max = enhancement?.maxAttempts ?? Number(latest?.metadata.maxAttempts);
      return max ? `attempt ${attempt} of ${max}` : `attempt ${attempt}`;
    }
    case "llm-qa": {
      if (enhancement) {
        if (enhancement.passedIteration !== null)
          return `passed @${enhancement.passedIteration}`;
        const judged = enhancement.attempts.filter((attempt) => attempt.qa).length;
        return judged > 0 ? `failed ×${judged}` : null;
      }
      // Mid-run there is no summary yet, only the verdicts logged so far.
      const verdicts = own
        .map((hop) => metadataOf<ImageQaResult>(hop, "qa"))
        .filter((qa): qa is ImageQaResult => qa !== null);
      if (verdicts.length === 0) return null;
      const passed = verdicts.find((qa) => qa.passed);
      return passed ? `passed @${passed.iteration}` : `failed ×${verdicts.length}`;
    }
    case "retry":
      return own.length > 0
        ? `${own.length} revision${own.length === 1 ? "" : "s"}`
        : null;
    case "post": {
      const check =
        enhancement?.finalCheck ?? metadataOf<FinalCheck>(latest, "finalCheck");
      if (!check) return null;
      const failed = check.checks.filter((item) => !item.passed).length;
      return check.passed
        ? `${check.checks.length} checks passed`
        : `${failed} check${failed === 1 ? "" : "s"} failed`;
    }
    case "publish": {
      const kind =
        result?.outcome === "published_enhanced"
          ? "enhanced"
          : result?.outcome === "published_original"
            ? "original"
            : latest?.status === "completed"
              ? String(latest.metadata.kind ?? "")
              : "";
      return kind ? `→ published ${kind}` : null;
    }
    case "passk": {
      if (!summary) return null;
      const { cohort, overall } = summary.passAtK;
      const last = overall[overall.length - 1];
      if (!cohort || !last) return "no judged runs yet";
      return `${percent(last.rate)} by k=${last.k} · n=${cohort}`;
    }
    case "matrix": {
      if (!summary) return null;
      const { labelled, accuracy } = summary.confusion;
      if (!labelled || accuracy === null) return "no human labels yet";
      return `${percent(accuracy)} accuracy · n=${labelled}`;
    }
    default:
      return null;
  }
}
