"use client";

import type { AssessmentRow, RunOutcome } from "@/lib/api";
import { Panel, PanelHeader } from "@/components/ui/panel";
import { rowTitle } from "@/lib/run";
import { cn } from "@/lib/utils";
import { TimeAgo } from "./time-ago";

const OUTCOME_SHORT: Record<RunOutcome, { text: string; tone: string }> = {
  published_enhanced: { text: "published", tone: "text-keep" },
  published_original: { text: "published", tone: "text-keep" },
  held_for_review: { text: "held", tone: "text-review" },
  rejected: { text: "rejected", tone: "text-fail" },
  error: { text: "error", tone: "text-fail" },
};

/**
 * Persisted runs for the signed-in user. The tallies are plain descriptive
 * counts over the rows listed here; the labelled eval (pass@k, confusion
 * matrix) lives in the eval report.
 */
export function RunHistory({
  rows,
  activeRunId,
  loading,
  onSelect,
  index,
  className,
}: {
  rows: AssessmentRow[];
  activeRunId: string | null;
  loading: boolean;
  onSelect: (row: AssessmentRow) => void;
  index?: number;
  className?: string;
}) {
  const tally = {
    enhance: rows.filter((row) => row.label === "ENHANCE").length,
    keep: rows.filter((row) => row.label === "KEEP").length,
    review: rows.filter((row) => row.needsReview).length,
    failed: rows.filter((row) => row.status === "failed").length,
  };

  return (
    <Panel className={cn("min-h-0", className)}>
      <PanelHeader
        title="Runs"
        index={index}
        label="Runs"
        aside={
          <span className="font-mono text-[10.5px] text-faint" aria-live="polite">
            {loading ? "refreshing" : `${rows.length} logged`}
          </span>
        }
      />

      {rows.length > 0 && (
        <ul className="flex shrink-0 flex-wrap gap-x-3 gap-y-1 border-b border-line-soft px-3 py-1.5 text-[11px]">
          <Tally tone="text-enhance" value={tally.enhance} label="enhance" />
          <Tally tone="text-keep" value={tally.keep} label="keep" />
          <Tally tone="text-review" value={tally.review} label="review" />
          <Tally tone="text-fail" value={tally.failed} label="failed" />
        </ul>
      )}

      <div className="thin-scroll min-h-0 flex-1 overflow-y-auto">
        {rows.length === 0 && !loading && (
          <p className="px-3 py-6 text-[12px] leading-5 text-faint">
            No runs yet. Each run lands here as soon as it finishes, including
            the ones that fail.
          </p>
        )}
        {rows.length === 0 && loading && (
          <p className="px-3 py-6 text-[12px] text-faint">Loading runs…</p>
        )}
        <ol className="flex flex-col">
          {rows.map((row) => {
            const active = row.id === activeRunId;
            return (
              <li key={row.id} className="border-b border-line-soft">
                <button
                  type="button"
                  aria-current={active ? "true" : undefined}
                  onClick={() => onSelect(row)}
                  className={cn(
                    "flex w-full flex-col gap-1 px-3 py-2 text-left transition-colors",
                    active
                      ? "bg-brand/[.07] ring-1 ring-inset ring-brand/50"
                      : "hover:bg-raised active:bg-line-soft",
                  )}
                >
                  <span className="flex items-center gap-2">
                    <span
                      className={cn(
                        "shrink-0 rounded-[3px] px-1 py-px font-mono text-[9.5px] font-medium",
                        row.status === "failed"
                          ? "bg-fail/15 text-fail"
                          : row.label === "ENHANCE"
                            ? "bg-enhance/15 text-enhance"
                            : "bg-keep/15 text-keep",
                      )}
                    >
                      {row.status === "failed" ? "FAILED" : row.label}
                    </span>
                    <span className="truncate text-[12px] text-text">
                      {rowTitle(row)}
                    </span>
                  </span>

                  <span className="flex items-center gap-2 font-mono text-[10px] text-faint">
                    <span>{row.source}</span>
                    {row.decider === "jev" && <span className="text-brand">jev</span>}
                    {row.confidence !== null && (
                      <span>{row.confidence.toFixed(2)} conf</span>
                    )}
                    {row.outcome ? (
                      <span className={OUTCOME_SHORT[row.outcome].tone}>
                        {OUTCOME_SHORT[row.outcome].text}
                      </span>
                    ) : (
                      row.needsReview && <span className="text-review">review</span>
                    )}
                    {row.humanLabel && (
                      <span
                        className={row.humanLabel === row.label ? "text-muted" : "text-fail"}
                        title={`Human label: ${row.humanLabel}${
                          row.label && row.humanLabel !== row.label
                            ? ", disagrees with the agent"
                            : ""
                        }`}
                      >
                        human {row.humanLabel.toLowerCase()}
                      </span>
                    )}
                    <span className="ml-auto shrink-0">
                      <TimeAgo iso={row.createdAt} />
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      </div>
    </Panel>
  );
}

function Tally({
  tone,
  value,
  label,
}: {
  tone: string;
  value: number;
  label: string;
}) {
  return (
    <li className="flex items-center gap-1">
      <span className={cn("font-mono tabular-nums", tone)}>{value}</span>
      <span className="text-faint">{label}</span>
    </li>
  );
}
