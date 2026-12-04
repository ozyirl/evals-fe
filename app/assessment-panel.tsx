"use client";

import { useState, type ReactNode } from "react";
import type { AssessmentScores, EnhancementPrompt, GateRecord } from "@/lib/api";
import { boxButtonClass } from "@/components/ui/panel";
import { formatMs } from "@/lib/pipeline";
import type { ViewRun } from "@/lib/run";
import { cn } from "@/lib/utils";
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

/** Mono section label used inside the run tabs. */
export function Label({ children }: { children: ReactNode }) {
  return (
    <h3 className="font-mono text-[10px] uppercase tracking-[0.14em] text-faint">
      {children}
    </h3>
  );
}

/** The first pass for one run: Agent 1's scores and decision, and Agent 2's plan. */
export function AssessmentPanel({ run }: { run: ViewRun }) {
  if (!run.result) {
    return (
      <div className="p-3">
        <div className="rounded-[4px] border border-fail/40 bg-fail/[.06] p-3">
          <p className="text-[13px] font-medium text-fail">Run failed</p>
          <p className="mt-1 text-[13px] text-muted">
            {run.errorMessage ?? "The pipeline did not produce an assessment."}
          </p>
          <p className="mt-2 text-[11.5px] leading-5 text-faint">
            Failed runs stay in history on purpose: a rejected URL or a model
            error is an eval signal, not something to drop.
          </p>
        </div>
      </div>
    );
  }

  const { assessment, label, needsReview, destination, enhancementPrompt, gate } =
    run.result;
  const jevRun = gate?.decider === "jev";

  return (
    <div className="flex flex-col gap-4 p-3">
      <div className="flex flex-wrap items-center gap-2">
        <span
          className={cn(
            "rounded-[3px] px-1.5 py-0.5 font-mono text-[11px] font-medium",
            label === "ENHANCE" ? "bg-enhance/15 text-enhance" : "bg-keep/15 text-keep",
          )}
        >
          {label}
        </span>
        <span className="font-mono text-[11px] text-muted">routed to {destination}</span>
        {needsReview && (
          <span className="rounded-[3px] bg-review/15 px-1.5 py-0.5 text-[11px] font-medium text-review">
            Needs human review
          </span>
        )}
        <span className="ml-auto flex items-center gap-1.5 font-mono text-[10.5px] text-faint">
          {jevRun && (
            <span className="rounded-[3px] border border-brand/40 px-1 text-brand">
              JEV
            </span>
          )}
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

      {jevRun && gate?.shadow && <GateCompare gate={gate} />}

      <p className="text-[13px] leading-6 text-muted">
        {jevRun && (
          <span className="mr-1.5 font-mono text-[10px] uppercase tracking-[0.14em] text-faint">
            Gemini&apos;s notes
          </span>
        )}
        {assessment.reason}
      </p>

      <section className="flex flex-col gap-2">
        <Label>Agent 1 · quality scores</Label>
        <div className="grid gap-x-8 gap-y-2 sm:grid-cols-2">
          {SCORE_LABELS.map(([key, name]) => (
            <ScoreBar key={key} label={name} value={assessment.scores[key]} />
          ))}
        </div>
      </section>

      {assessment.issues.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 font-mono text-[10px] uppercase tracking-[0.14em] text-faint">
            Issues
          </span>
          {assessment.issues.map((issue) => (
            <span
              key={issue}
              className="rounded-[3px] border border-line px-1.5 py-0.5 text-[11px] text-muted"
            >
              {issue}
            </span>
          ))}
        </div>
      )}

      {enhancementPrompt ? (
        <Prompt prompt={enhancementPrompt} title="Agent 2 · enhancement prompt" />
      ) : (
        <p className="rounded-[4px] border border-dashed border-line px-3 py-2 text-[11.5px] text-faint">
          No enhancement prompt. The prompting agent only runs for images
          routed to enhancement.
        </p>
      )}
    </div>
  );
}

/**
 * On a Jev run, Jev's call beside the one Gemini made on the same image. The
 * pair is what the head-to-head in the eval report scores.
 */
function GateCompare({ gate }: { gate: GateRecord }) {
  const shadow = gate.shadow!;
  const agree = shadow.decision === gate.decision;
  return (
    <section className="flex flex-col gap-1.5">
      <Label>Gate call · Jev decides, Gemini shadows</Label>
      <div className="grid grid-cols-2 overflow-hidden rounded-[4px] border border-line text-[12px]">
        <div className="flex flex-col gap-0.5 p-2">
          <span className="font-mono text-[10px] text-faint">Jev · acted on</span>
          <span className="font-mono text-text">{gate.decision}</span>
          <span className="font-mono text-[10.5px] tabular-nums text-muted">
            conf {gate.confidence.toFixed(2)}
            {gate.probabilities &&
              ` · holistic P(enhance) ${gate.probabilities.ENHANCE.toFixed(2)}`}
          </span>
        </div>
        <div className="flex flex-col gap-0.5 border-l border-line p-2">
          <span className="font-mono text-[10px] text-faint">Gemini · shadow</span>
          <span className={cn("font-mono", agree ? "text-text" : "text-review")}>
            {shadow.decision}
          </span>
          <span className="font-mono text-[10.5px] tabular-nums text-muted">
            conf {shadow.confidence.toFixed(2)} · {agree ? "agrees" : "disagrees"}
          </span>
        </div>
      </div>
      {gate.defects && <Defects defects={gate.defects} />}
    </section>
  );
}

/** Mirrors JEV_GATE_POLICY on the server. */
const DEFECT_ENHANCE_AT = 0.6;
const DEFECT_KEEP_BELOW = 0.5;

const DEFECT_LABEL: Record<string, string> = {
  blurry: "Blurry",
  low_res: "Low-res / noisy",
  dark: "Too dark",
  overexposed: "Overexposed",
  dull_colour: "Dull colour",
  cluttered: "Cluttered",
  badly_framed: "Badly framed",
};

/**
 * Jev's yes/no answer per defect, worst first. Any one at or over the line
 * means ENHANCE; all under the lower line means KEEP; in between is held.
 */
function Defects({ defects }: { defects: Record<string, number> }) {
  const rows = Object.entries(defects).sort(([, a], [, b]) => b - a);
  return (
    <div className="flex flex-col gap-1.5 pt-1">
      <p className="text-[11px] text-faint">
        Defects Jev sees · ENHANCE at ≥ {DEFECT_ENHANCE_AT} on any, KEEP when
        all are under {DEFECT_KEEP_BELOW}
      </p>
      <ul className="grid gap-x-8 gap-y-1.5 sm:grid-cols-2">
        {rows.map(([key, p]) => {
          const tone =
            p >= DEFECT_ENHANCE_AT
              ? "bg-enhance"
              : p >= DEFECT_KEEP_BELOW
                ? "bg-review"
                : "bg-faint";
          return (
            <li key={key} className="flex items-center gap-3 text-[11px]">
              <span className="w-28 shrink-0 text-muted">
                {DEFECT_LABEL[key] ?? key.replace(/_/g, " ")}
              </span>
              <span className="relative h-1.5 flex-1 bg-line-soft">
                <span
                  className={cn("absolute inset-y-0 left-0", tone)}
                  style={{ width: `${Math.round(p * 100)}%` }}
                />
                <span
                  aria-hidden
                  className="absolute -top-[3px] h-3 w-px bg-muted"
                  style={{ left: `${DEFECT_ENHANCE_AT * 100}%` }}
                />
              </span>
              <span className="w-8 shrink-0 text-right font-mono tabular-nums text-text">
                {p.toFixed(2)}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** Confidence against the 0.6 gate, because that number decides the branch. */
function Confidence({ value }: { value: number }) {
  const flagged = value < REVIEW_THRESHOLD;

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-baseline justify-between text-[11px]">
        <span className="text-faint">
          Confidence <span className="font-mono">· gate at {REVIEW_THRESHOLD}</span>
        </span>
        <span className={cn("font-mono tabular-nums", flagged ? "text-review" : "text-text")}>
          {value.toFixed(2)}
        </span>
      </div>
      <div className="relative h-1.5 bg-line-soft">
        <div
          className={cn("h-full", flagged ? "bg-review" : "bg-keep")}
          style={{ width: `${Math.min(100, Math.max(0, value * 100))}%` }}
        />
        <span
          aria-hidden
          className="absolute -top-[3px] h-3 w-px bg-muted"
          style={{ left: `${REVIEW_THRESHOLD * 100}%` }}
        />
      </div>
    </div>
  );
}

function ScoreBar({ label, value }: { label: string; value: number }) {
  const tone = value >= 8 ? "bg-keep" : value >= 5 ? "bg-enhance" : "bg-fail";

  return (
    <div className="flex items-center gap-3">
      <span className="w-20 shrink-0 text-[11.5px] text-faint">{label}</span>
      <div className="h-1.5 flex-1 bg-line-soft">
        <div className={cn("h-full", tone)} style={{ width: `${(value / 10) * 100}%` }} />
      </div>
      <span className="w-9 shrink-0 text-right font-mono text-[11px] tabular-nums text-muted">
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
    <section className="flex flex-col gap-3 rounded-[4px] border border-line bg-raised p-3">
      <div className="flex items-center justify-between gap-3">
        <Label>{title}</Label>
        <button
          type="button"
          aria-pressed={raw}
          onClick={() => setRaw((value) => !value)}
          className={boxButtonClass}
        >
          {raw ? "Readable" : "Raw JSON"}
        </button>
      </div>

      {raw ? (
        <pre className="thin-scroll max-h-72 overflow-auto rounded-[3px] bg-ink p-3 font-mono text-[11px] leading-5 text-muted">
          {JSON.stringify(prompt, null, 2)}
        </pre>
      ) : (
        <>
          <p className="text-[13px] leading-6 text-text">{prompt.prompt}</p>

          <ul className="flex flex-col gap-1.5">
            {prompt.edits.map((edit) => (
              <li key={`${edit.issue}-${edit.instruction}`} className="flex items-start gap-2 text-[12px]">
                <span
                  className={cn(
                    "mt-0.5 w-14 shrink-0 rounded-[3px] border px-1 py-px text-center font-mono text-[10px]",
                    PRIORITY_STYLE[edit.priority],
                  )}
                >
                  {edit.priority}
                </span>
                <span className="text-muted">
                  <span className="text-text">{edit.issue}:</span> {edit.instruction}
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
    </section>
  );
}
