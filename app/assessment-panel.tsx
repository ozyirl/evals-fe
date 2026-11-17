"use client";

import { useState } from "react";
import type { AssessmentScores, EnhancementPrompt } from "@/lib/api";
import { formatMs } from "@/lib/pipeline";
import type { ViewRun } from "@/lib/run";
import { TimeAgo } from "./time-ago";

const SCORE_LABELS: [keyof AssessmentScores, string][] = [
  ["lighting", "Lighting"],
  ["sharpness", "Sharpness"],
  ["composition", "Composition"],
  ["background", "Background"],
  ["color", "Color"],
  ["overall", "Overall"],
];

/** Matches LOW_CONFIDENCE_THRESHOLD in the graph. */
const REVIEW_THRESHOLD = 0.6;

const PRIORITY_STYLE = {
  high: "border-fail/40 text-fail",
  medium: "border-enhance/40 text-enhance",
  low: "border-line text-muted",
} as const;

export function AssessmentPanel({ run }: { run: ViewRun }) {
  if (!run.result) {
    return (
      <section className="rounded-xl border border-fail/40 bg-fail/[.06] p-4">
        <h2 className="text-sm font-semibold">Run failed</h2>
        <p className="mt-1 text-sm text-muted">
          {run.errorMessage ?? "The pipeline did not produce an assessment."}
        </p>
        <p className="mt-3 font-mono text-[11px] text-faint">
          Failed runs stay in history on purpose — a rejected URL or a model
          error is an eval signal, not something to drop.
        </p>
      </section>
    );
  }

  const { assessment, label, needsReview, destination, enhancementPrompt } =
    run.result;

  return (
    <section className="flex flex-col gap-4 rounded-xl border border-line bg-panel p-4">
      <div className="flex flex-wrap items-center gap-2">
        <span
          className={`rounded-md px-2.5 py-1 text-xs font-semibold tracking-wide ${
            label === "ENHANCE"
              ? "bg-enhance/15 text-enhance"
              : "bg-keep/15 text-keep"
          }`}
        >
          {label}
        </span>
        <span className="rounded-md border border-line px-2 py-1 font-mono text-[11px] text-muted">
          routed → {destination}
        </span>
        {needsReview && (
          <span className="rounded-md bg-review/15 px-2 py-1 text-[11px] font-medium text-review">
            Needs human review
          </span>
        )}
        <span className="ml-auto flex items-center gap-1.5 font-mono text-[11px] text-faint">
          <span>{run.model ?? "gemini"}</span>
          {run.latencyMs ? <span>· {formatMs(run.latencyMs)}</span> : null}
          {run.createdAt && (
            <>
              <span>·</span>
              <TimeAgo iso={run.createdAt} />
            </>
          )}
        </span>
      </div>

      <Confidence value={assessment.confidence} />

      <p className="text-sm leading-6 text-muted">{assessment.reason}</p>

      <div className="grid gap-x-8 gap-y-2.5 sm:grid-cols-2">
        {SCORE_LABELS.map(([key, label]) => (
          <ScoreBar key={key} label={label} value={assessment.scores[key]} />
        ))}
      </div>

      {assessment.issues.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] text-faint">Issues</span>
          {assessment.issues.map((issue) => (
            <span
              key={issue}
              className="rounded-md border border-line px-2 py-0.5 text-[11px] text-muted"
            >
              {issue}
            </span>
          ))}
        </div>
      )}

      {enhancementPrompt ? (
        <Prompt prompt={enhancementPrompt} />
      ) : (
        <p className="rounded-lg border border-dashed border-line-soft px-3 py-2 text-[11px] text-faint">
          No enhancement prompt — the prompting agent only runs for images
          routed to enhancement.
        </p>
      )}
    </section>
  );
}

/** Confidence against the 0.6 gate, because that number decides the branch. */
function Confidence({ value }: { value: number }) {
  const flagged = value < REVIEW_THRESHOLD;

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-baseline justify-between text-[11px]">
        <span className="text-faint">Confidence</span>
        <span
          className={`font-mono ${flagged ? "text-review" : "text-muted"}`}
        >
          {value.toFixed(2)}
        </span>
      </div>
      <div className="relative h-1.5 rounded-full bg-line-soft">
        <div
          className={`h-full rounded-full ${flagged ? "bg-review" : "bg-keep"}`}
          style={{ width: `${Math.min(100, Math.max(0, value * 100))}%` }}
        />
        <span
          className="absolute top-[-3px] h-[12px] w-px bg-faint"
          style={{ left: `${REVIEW_THRESHOLD * 100}%` }}
          title="Review threshold (0.6)"
        />
      </div>
    </div>
  );
}

function ScoreBar({ label, value }: { label: string; value: number }) {
  const tone =
    value >= 8 ? "bg-keep" : value >= 5 ? "bg-enhance" : "bg-fail";

  return (
    <div className="flex items-center gap-3">
      <span className="w-20 shrink-0 text-[11px] text-faint">{label}</span>
      <div className="h-1.5 flex-1 rounded-full bg-line-soft">
        <div
          className={`h-full rounded-full ${tone}`}
          style={{ width: `${(value / 10) * 100}%` }}
        />
      </div>
      <span className="w-8 shrink-0 text-right font-mono text-[11px] text-muted">
        {value}/10
      </span>
    </div>
  );
}

/** The prompter's JSON, read as instructions rather than as a blob. */
export function Prompt({
  prompt,
  title = "Enhancement prompt",
}: {
  prompt: EnhancementPrompt;
  title?: string;
}) {
  const [raw, setRaw] = useState(false);

  return (
    <div className="flex flex-col gap-3 rounded-lg border border-line bg-raised p-3">
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-xs font-semibold">{title}</h3>
        <button
          type="button"
          onClick={() => setRaw((value) => !value)}
          className="rounded border border-line px-2 py-0.5 text-[11px] text-muted transition-colors hover:bg-line-soft"
        >
          {raw ? "Readable" : "Raw JSON"}
        </button>
      </div>

      {raw ? (
        <pre className="thin-scroll max-h-72 overflow-auto rounded bg-ink p-3 font-mono text-[11px] leading-5 text-muted">
          {JSON.stringify(prompt, null, 2)}
        </pre>
      ) : (
        <>
          <p className="text-sm leading-6 text-text">{prompt.prompt}</p>

          <ul className="flex flex-col gap-1.5">
            {prompt.edits.map((edit) => (
              <li
                key={`${edit.issue}-${edit.instruction}`}
                className="flex items-start gap-2 text-[12px]"
              >
                <span
                  className={`mt-0.5 shrink-0 rounded border px-1.5 py-0.5 font-mono text-[10px] ${
                    PRIORITY_STYLE[edit.priority]
                  }`}
                >
                  {edit.priority}
                </span>
                <span className="text-muted">
                  <span className="text-text">{edit.issue}</span> —{" "}
                  {edit.instruction}
                </span>
              </li>
            ))}
          </ul>

          <div className="grid gap-3 border-t border-line-soft pt-3 sm:grid-cols-2">
            <div>
              <p className="mb-1 text-[11px] text-faint">Preserve</p>
              <ul className="flex flex-col gap-0.5 text-[12px] text-muted">
                {prompt.preserve.map((item) => (
                  <li key={item}>· {item}</li>
                ))}
              </ul>
            </div>
            <div>
              <p className="mb-1 text-[11px] text-faint">Never</p>
              <p className="text-[12px] text-muted">{prompt.negativePrompt}</p>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
