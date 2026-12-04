"use client";

import type { EvalSummary, FinalCheck, ImageQaResult } from "@/lib/api";
import {
  boxButtonClass,
  Panel,
  PanelHeader,
  Pip,
} from "@/components/ui/panel";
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
import { LoopDiagram, type StageView, type Taken } from "./loop-diagram";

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
  index,
  onOpenEval,
  className,
}: {
  statuses: Record<string, StageStatus>;
  hops: Hop[];
  result: RunResult | null;
  summary?: EvalSummary | null;
  index?: number;
  /** Opens the full eval report; the footer button is hidden without it. */
  onOpenEval?: () => void;
  className?: string;
}) {
  const branch = gateBranch(hops);
  const views: Record<string, StageView> = Object.fromEntries(
    STAGES.map((stage) => [
      stage.key,
      {
        status: statuses[stage.key] ?? "idle",
        note: stageNote(stage, hops, branch, result, summary),
        latency: stageLatency(hopsForStage(hops, stage)),
      },
    ]),
  );
  const taken: Taken = {
    held: branch === "flag_for_review" || result?.outcome === "held_for_review",
    keep:
      result?.outcome === "published_original" ||
      (result?.destination === "keep" && !result.needsReview),
    rejected: result?.outcome === "rejected",
  };

  return (
    <Panel className={className}>
      <PanelHeader
        title="Closed loop"
        index={index}
        label="Loop"
        aside={
          <span className="hidden font-mono text-[10px] text-faint lg:inline">
            Coloured from this run&apos;s pipeline_events
          </span>
        }
      />
      <div className="px-3 pb-2 pt-3">
        <LoopDiagram views={views} taken={taken} />
      </div>
      <footer className="flex min-h-9 flex-wrap items-center gap-x-4 gap-y-2 border-t border-line-soft px-3 py-1.5">
        <Legend />
        {onOpenEval && (
          <div className="ml-auto flex min-w-0 items-center gap-3">
            <EvalLine summary={summary} />
            <button type="button" onClick={onOpenEval} className={boxButtonClass}>
              View eval report
            </button>
          </div>
        )}
      </footer>
    </Panel>
  );
}

function EvalLine({ summary }: { summary: EvalSummary | null }) {
  if (!summary) {
    return <span className="truncate font-mono text-[10.5px] text-faint">No eval summary</span>;
  }
  const { cohort, overall } = summary.passAtK;
  const last = overall[overall.length - 1];
  const { labelled, accuracy } = summary.confusion;
  return (
    <span className="hidden min-w-0 truncate font-mono text-[10.5px] text-faint sm:inline">
      pass@k{" "}
      <span className="text-text">
        {cohort && last ? `${percent(last.rate)} by k=${last.k}` : "n/a"}
      </span>{" "}
      · n={cohort}
      <span className="px-2 text-line">|</span>
      accuracy{" "}
      <span className="text-text">
        {labelled && accuracy !== null ? percent(accuracy) : "n/a"}
      </span>{" "}
      · n={labelled}
    </span>
  );
}

function Legend() {
  const items = [
    ["bg-keep", "ran"],
    ["bg-brand", "running"],
    ["bg-fail", "failed"],
    ["bg-line", "skipped"],
    ["bg-faint/50", "idle"],
  ] as const;

  return (
    <ul className="hidden flex-wrap items-center gap-3 text-[11px] text-faint md:flex">
      {items.map(([pip, label]) => (
        <li key={label} className="flex items-center gap-1.5">
          <Pip className={pip} />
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
      return branch === "flag_for_review" ? "held for human" : "auto-labelled";
    case "route":
      return result ? `to ${result.destination}` : null;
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
      return kind ? `published ${kind}` : null;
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
      return `${percent(accuracy)} acc · n=${labelled}`;
    }
    default:
      return null;
  }
}
