"use client";

import type { ImageAssessmentResult } from "@/lib/api";
import {
  formatMs,
  gateBranch,
  STAGES,
  type Hop,
  type Stage,
  type StageStatus,
} from "@/lib/pipeline";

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
    note: "running today",
    tone: "text-keep",
  },
  {
    pass: "second" as const,
    label: "Pass 2",
    note: "designed, not built",
    tone: "text-faint",
  },
  {
    pass: "eval" as const,
    label: "Eval layer",
    note: "designed, not built",
    tone: "text-faint",
  },
];

/**
 * The graph the server actually executes, plus the parts of the design that do
 * not exist yet. Built stages take their status from logged hops, so nothing
 * here is animated on a guess.
 */
export function PipelineGraph({
  statuses,
  hops,
  result,
}: {
  statuses: Record<string, StageStatus>;
  hops: Hop[];
  result: ImageAssessmentResult | null;
}) {
  const byStep = new Map(hops.map((hop) => [hop.step, hop]));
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
              <span className={`text-xs ${lane.tone}`}>{lane.note}</span>
            </div>
            <div className="thin-scroll -mx-1 flex items-stretch gap-1 overflow-x-auto px-1 pb-2">
              {STAGES.filter((stage) => stage.pass === lane.pass).map(
                (stage, index, lanes) => (
                  <div key={stage.key} className="flex items-stretch">
                    <Node
                      stage={stage}
                      status={statuses[stage.key] ?? "idle"}
                      note={stageNote(stage, byStep, branch, result)}
                      latency={
                        stage.step
                          ? formatMsOrNull(
                              stage.step
                                .split("|")
                                .map((step) => byStep.get(step))
                                .find(Boolean)?.latencyMs,
                            )
                          : null
                      }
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
    ["bg-line", "skipped branch"],
    ["ring-1 ring-faint", "not built"],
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

function formatMsOrNull(ms: number | null | undefined): string | null {
  return ms === null || ms === undefined ? null : formatMs(ms);
}

/** The one line of run-specific evidence a node earns once it has executed. */
function stageNote(
  stage: Stage,
  byStep: Map<string, Hop>,
  branch: "label" | "flag_for_review" | null,
  result: ImageAssessmentResult | null,
): string | null {
  switch (stage.key) {
    case "resolve": {
      const meta = byStep.get("resolve_image")?.metadata;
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
      return byStep.get("persist_assessment") ? "row + hops written" : null;
    default:
      return null;
  }
}
