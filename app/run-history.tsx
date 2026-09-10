"use client";

import type { AssessmentRow } from "@/lib/api";
import { rowTitle } from "@/lib/run";
import { TimeAgo } from "./time-ago";

/**
 * Persisted runs for the signed-in user. The tallies are plain descriptive
 * counts over those runs — the labelled eval (pass@k, confusion matrix) is the
 * part that does not exist yet.
 */
export function RunHistory({
  rows,
  activeRunId,
  loading,
  onSelect,
}: {
  rows: AssessmentRow[];
  activeRunId: string | null;
  loading: boolean;
  onSelect: (row: AssessmentRow) => void;
}) {
  const tally = {
    enhance: rows.filter((row) => row.label === "ENHANCE").length,
    keep: rows.filter((row) => row.label === "KEEP").length,
    review: rows.filter((row) => row.needsReview).length,
    failed: rows.filter((row) => row.status === "failed").length,
  };

  return (
    <section className="flex min-h-0 flex-col rounded-xl border border-line bg-panel">
      <div className="border-b border-line px-4 py-3">
        <h2 className="text-sm font-semibold">Runs</h2>
        <p className="text-xs text-faint">
          {rows.length} logged{loading ? " · refreshing" : ""}
        </p>
        {rows.length > 0 && (
          <ul className="mt-2.5 flex flex-wrap gap-x-3 gap-y-1 text-[11px]">
            <Tally tone="text-enhance" value={tally.enhance} label="enhance" />
            <Tally tone="text-keep" value={tally.keep} label="keep" />
            <Tally tone="text-review" value={tally.review} label="review" />
            <Tally tone="text-fail" value={tally.failed} label="failed" />
          </ul>
        )}
      </div>

      <div className="thin-scroll flex-1 overflow-y-auto">
        {rows.length === 0 && !loading && (
          <p className="px-4 py-6 text-xs text-faint">
            Nothing yet. Your runs land here as soon as one completes.
          </p>
        )}
        <ol className="flex flex-col">
          {rows.map((row) => (
            <li key={row.id}>
              <button
                type="button"
                onClick={() => onSelect(row)}
                className={`flex w-full flex-col gap-1.5 border-b border-line-soft px-4 py-3 text-left transition-colors hover:bg-raised ${
                  row.id === activeRunId ? "bg-raised" : ""
                }`}
              >
                <span className="flex items-center gap-2">
                  <span
                    className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                      row.status === "failed"
                        ? "bg-fail/15 text-fail"
                        : row.label === "ENHANCE"
                          ? "bg-enhance/15 text-enhance"
                          : "bg-keep/15 text-keep"
                    }`}
                  >
                    {row.status === "failed" ? "FAILED" : row.label}
                  </span>
                  <span className="truncate text-[12px] text-muted">
                    {rowTitle(row)}
                  </span>
                </span>

                <span className="flex items-center gap-2 font-mono text-[10px] text-faint">
                  <span>{row.source}</span>
                  {row.confidence !== null && (
                    <span>{row.confidence.toFixed(2)} conf</span>
                  )}
                  {row.needsReview && (
                    <span className="text-review">review</span>
                  )}
                  <span className="ml-auto">
                    <TimeAgo iso={row.createdAt} />
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ol>
      </div>
    </section>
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
      <span className={`font-mono ${tone}`}>{value}</span>
      <span className="text-faint">{label}</span>
    </li>
  );
}
