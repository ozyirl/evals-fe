"use client";

import { useState } from "react";
import type {
  EnhancementAttempt,
  EnhancementSummary,
  FinalCheck,
  ImageQaResult,
  RunOutcome,
} from "@/lib/api";
import { boxButtonClass, CornerFrame, Pip } from "@/components/ui/panel";
import { QA_GOALS, QA_MIN_CONFIDENCE, qaThresholds } from "@/lib/qa";
import {
  bestAttempt,
  OUTCOME_LABEL,
  OUTCOME_TONE,
  type ViewRun,
} from "@/lib/run";
import { cn } from "@/lib/utils";
import { Label, Prompt } from "./assessment-panel";

/**
 * The second pass for one run: every candidate the enhancer produced, what the
 * judge said about it, and where the run ended up. Scores are drawn against
 * the policy thresholds because those, not the raw numbers, decide a pass.
 */
export function EnhancementPanel({ run }: { run: ViewRun }) {
  if (!run.result) {
    return (
      <p className="p-3 text-[12px] text-faint">
        The first pass failed, so the second pass never started. The Decision
        tab has the error.
      </p>
    );
  }

  const { enhancement, outcome, outcomeReason, publishedImageUrl } = run.result;

  return (
    <div className="flex flex-col gap-4 p-3">
      <div className="flex flex-wrap items-center gap-2">
        {outcome && (
          <span
            className={cn(
              "rounded-[3px] px-1.5 py-0.5 text-[11px] font-medium",
              OUTCOME_TONE[outcome],
            )}
          >
            {OUTCOME_LABEL[outcome]}
          </span>
        )}
        {enhancement && (
          <span className="ml-auto font-mono text-[10.5px] text-faint">
            {enhancement.provider} · {enhancement.model} ·{" "}
            {enhancement.attempts.length}/{enhancement.maxAttempts} attempts
          </span>
        )}
      </div>

      {outcomeReason && (
        <p className="text-[13px] leading-6 text-muted">{outcomeReason}</p>
      )}

      {enhancement ? (
        <>
          <BeforeAfter
            original={run.preview}
            enhancement={enhancement}
            publishedImageUrl={publishedImageUrl}
            outcome={outcome}
          />

          <section className="flex flex-col gap-2">
            <Label>Agent 3 + LLM QA · attempts</Label>
            {enhancement.attempts.length > 0 ? (
              <ol className="flex flex-col gap-2">
                {enhancement.attempts.map((attempt) => (
                  <Attempt
                    key={attempt.iteration}
                    attempt={attempt}
                    accepted={attempt.iteration === enhancement.passedIteration}
                  />
                ))}
              </ol>
            ) : (
              <p className="rounded-[4px] border border-dashed border-line px-3 py-2 text-[11.5px] text-faint">
                The enhancer was entered but produced no candidate.
              </p>
            )}
          </section>

          {enhancement.finalCheck && <FinalChecks check={enhancement.finalCheck} />}
        </>
      ) : (
        <NoEnhancement
          outcome={outcome}
          hasReason={Boolean(outcomeReason)}
          publishedImageUrl={publishedImageUrl}
        />
      )}
    </div>
  );
}

/**
 * Why there is no candidate to show. The server's own reason wins when it sent
 * one; these lines only cover runs that have none.
 */
function NoEnhancement({
  outcome,
  hasReason,
  publishedImageUrl,
}: {
  outcome: RunOutcome | null;
  hasReason: boolean;
  publishedImageUrl: string | null;
}) {
  const explanation: Record<RunOutcome, string> = {
    published_original:
      "The agent kept this photo, so nothing was generated. The original went to the catalogue as it is.",
    published_enhanced:
      "An enhanced image was published, but its attempt history was not recorded.",
    held_for_review:
      "Held for a person before any edit was made: a call under the 0.6 confidence gate is never enhanced or published automatically.",
    rejected: "No candidate was accepted, and none was recorded.",
    error:
      "The second pass stopped on an error before a candidate was produced. The Hops tab has the failing step.",
  };

  return (
    <div className="flex flex-col gap-2 rounded-[4px] border border-dashed border-line px-3 py-2.5 text-[12px] leading-5 text-faint">
      <p>
        {!outcome
          ? "This run predates the second pass. Only the assessment and the prompt were recorded."
          : hasReason
            ? "No candidate image was generated for this run."
            : explanation[outcome]}
      </p>
      {publishedImageUrl && (
        <a
          href={publishedImageUrl}
          target="_blank"
          rel="noreferrer"
          className="w-fit max-w-full truncate font-mono text-[11px] text-muted underline decoration-line underline-offset-2 hover:text-text"
        >
          {publishedImageUrl}
        </a>
      )}
    </div>
  );
}

/** The original beside whatever the loop ended on. */
function BeforeAfter({
  original,
  enhancement,
  publishedImageUrl,
  outcome,
}: {
  original: string | null;
  enhancement: EnhancementSummary;
  publishedImageUrl: string | null;
  outcome: RunOutcome | null;
}) {
  const published = outcome === "published_enhanced" && publishedImageUrl;
  const candidate = published ? null : bestAttempt(enhancement);
  const after = published ? publishedImageUrl : (candidate?.imageUrl ?? null);

  const afterCaption = published
    ? "Output · published"
    : candidate
      ? `Candidate ${candidate.iteration} · not published`
      : "No candidate stored";

  return (
    <div className="grid grid-cols-2 gap-3">
      <Frame src={original} caption="Input · original" />
      <Frame src={after} caption={afterCaption} tone={published ? "text-keep" : "text-faint"} />
    </div>
  );
}

function Frame({
  src,
  caption,
  tone = "text-faint",
}: {
  src: string | null;
  caption: string;
  tone?: string;
}) {
  return (
    <figure className="flex min-w-0 flex-col gap-1.5">
      <CornerFrame className="p-1">
        {src ? (
          <a href={src} target="_blank" rel="noreferrer" className="block">
            {/* Arbitrary merchant hosts, CDN urls and local blobs all land here;
                next/image would need remotePatterns for each. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={src}
              alt={caption}
              width={400}
              height={300}
              className="aspect-[4/3] h-auto w-full bg-ink object-contain"
            />
          </a>
        ) : (
          <div className="grid aspect-[4/3] w-full place-items-center bg-ink font-mono text-[11px] text-faint">
            no image
          </div>
        )}
      </CornerFrame>
      <figcaption className={cn("truncate font-mono text-[10.5px]", tone)}>{caption}</figcaption>
    </figure>
  );
}

function attemptState(attempt: EnhancementAttempt): { label: string; tone: string } {
  if (attempt.qa?.passed) return { label: "Passed", tone: "bg-keep/15 text-keep" };
  if (attempt.qa?.needsReview) return { label: "Needs review", tone: "bg-review/15 text-review" };
  if (attempt.qa) return { label: "Failed", tone: "bg-fail/15 text-fail" };
  if (attempt.error) return { label: "Error", tone: "bg-fail/15 text-fail" };
  return { label: "Not judged", tone: "bg-line-soft text-muted" };
}

function Attempt({ attempt, accepted }: { attempt: EnhancementAttempt; accepted: boolean }) {
  const [showPlan, setShowPlan] = useState(false);
  const state = attemptState(attempt);

  return (
    <li
      className={cn(
        "flex flex-col gap-3 rounded-[4px] border p-3",
        accepted ? "border-keep/40 bg-keep/[.04]" : "border-line bg-raised",
      )}
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-mono text-[11px] text-text">Attempt {attempt.iteration}</span>
        <span className={cn("rounded-[3px] px-1.5 py-px text-[10.5px] font-medium", state.tone)}>
          {state.label}
        </span>
        {accepted && <span className="font-mono text-[10px] text-keep">accepted</span>}
        <span className="ml-auto font-mono text-[10px] text-faint">
          {[
            attempt.mimeType?.replace("image/", ""),
            attempt.byteSize !== null ? `${Math.round(attempt.byteSize / 1024)} KB` : null,
          ]
            .filter(Boolean)
            .join(" · ")}
        </span>
      </div>

      {attempt.error && (
        <p className="rounded-[3px] border border-fail/40 bg-fail/[.06] px-2 py-1.5 font-mono text-[11px] text-fail">
          {attempt.error}
        </p>
      )}

      <div className="flex flex-col gap-3 sm:flex-row">
        {attempt.imageUrl ? (
          <a href={attempt.imageUrl} target="_blank" rel="noreferrer" className="shrink-0">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={attempt.imageUrl}
              alt={`Candidate from attempt ${attempt.iteration}`}
              width={144}
              height={108}
              className="h-[108px] w-full rounded-[3px] border border-line bg-ink object-cover sm:w-36"
            />
          </a>
        ) : (
          <div className="grid h-[108px] w-full shrink-0 place-items-center rounded-[3px] border border-dashed border-line font-mono text-[10px] text-faint sm:w-36">
            not stored
          </div>
        )}

        {attempt.qa ? (
          <Verdict qa={attempt.qa} />
        ) : (
          <p className="text-[12px] leading-5 text-faint">
            No QA score for this candidate
            {attempt.error ? "" : ": the judge was never reached"}. An unscored
            attempt never counts as a pass.
          </p>
        )}
      </div>

      <div>
        <button
          type="button"
          aria-expanded={showPlan}
          onClick={() => setShowPlan((value) => !value)}
          className={boxButtonClass}
        >
          {showPlan ? "Hide plan" : "Show plan"}
        </button>
        {showPlan && (
          <div className="mt-2">
            <Prompt
              prompt={attempt.prompt}
              title={attempt.iteration === 1 ? "Plan used" : "Plan used · revised from the last verdict"}
            />
          </div>
        )}
      </div>
    </li>
  );
}

/** The judge's evidence for one candidate. */
function Verdict({ qa }: { qa: ImageQaResult }) {
  const jev = qa.judge === "jev";
  const thresholds = qaThresholds(qa.judge);
  return (
    <div className="flex min-w-0 flex-1 flex-col gap-2.5">
      {jev && (
        <p className="font-mono text-[10px] text-faint">
          Jev judged: each bar is the probability the condition holds. Gemini
          wrote the notes below.
        </p>
      )}
      <div className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
        {QA_GOALS.map((goal) => (
          <ThresholdBar
            key={goal.key}
            label={goal.label}
            hint={goal.hint}
            value={qa.scores[goal.key]}
            threshold={thresholds[goal.key]}
            shadow={qa.geminiScores?.[goal.key]}
          />
        ))}
        <ThresholdBar
          label={jev ? "Jev certainty" : "Judge confidence"}
          hint={
            jev
              ? "Its least decisive answer. Under the threshold one answer was close to a coin flip, so the candidate is held for a person."
              : "How sure the judge was. Below the threshold the candidate is held for a person."
          }
          value={qa.confidence}
          threshold={QA_MIN_CONFIDENCE}
          belowTone="bg-review"
          belowText="text-review"
        />
      </div>

      <p className="text-[12px] leading-5 text-muted">{qa.reason}</p>

      <Chips label="Violations" items={qa.preservationViolations} tone="border-fail/40 text-fail" />
      <Chips label="Remaining" items={qa.issues} tone="border-line text-muted" />

      {!qa.improved && (
        <p className="font-mono text-[10px] text-faint">judge saw no visible net improvement</p>
      )}
    </div>
  );
}

/** A 0 to 1 score against the line it has to clear. */
function ThresholdBar({
  label,
  hint,
  value,
  threshold,
  shadow,
  belowTone = "bg-fail",
  belowText = "text-fail",
}: {
  label: string;
  hint: string;
  value: number;
  threshold: number;
  /** Gemini's score for the same goal on a Jev verdict; informational only. */
  shadow?: number;
  belowTone?: string;
  belowText?: string;
}) {
  const clears = value >= threshold;

  return (
    <div className="flex flex-col gap-1" title={`${hint} Needs ≥ ${threshold}.`}>
      <div className="flex items-baseline justify-between gap-2 text-[11px]">
        <span className="truncate text-faint">{label}</span>
        <span className={cn("font-mono tabular-nums", clears ? "text-text" : belowText)}>
          {value.toFixed(2)}
          <span className="text-faint"> / {threshold}</span>
        </span>
      </div>
      <div className="relative h-1.5 bg-line-soft">
        <div
          className={cn("h-full", clears ? "bg-keep" : belowTone)}
          style={{ width: `${Math.min(100, Math.max(0, value * 100))}%` }}
        />
        <span
          aria-hidden
          className="absolute -top-[3px] h-3 w-px bg-muted"
          style={{ left: `${threshold * 100}%` }}
        />
      </div>
      {shadow !== undefined && (
        <span className="font-mono text-[10px] tabular-nums text-faint">
          Gemini scored {shadow.toFixed(2)}
        </span>
      )}
    </div>
  );
}

function Chips({ label, items, tone }: { label: string; items: string[]; tone: string }) {
  if (items.length === 0) return null;

  return (
    <div className="flex flex-wrap items-start gap-1.5">
      <span className="pt-0.5 text-[11px] text-faint">{label}</span>
      {items.map((item) => (
        <span key={item} className={cn("rounded-[3px] border px-1.5 py-0.5 text-[11px]", tone)}>
          {item}
        </span>
      ))}
    </div>
  );
}

/** The deterministic gate between an accepted candidate and the catalogue. */
function FinalChecks({ check }: { check: FinalCheck }) {
  return (
    <section className="flex flex-col gap-2 rounded-[4px] border border-line bg-raised p-3">
      <div className="flex items-center gap-2">
        <Label>Post-process · last QA</Label>
        <span
          className={cn(
            "rounded-[3px] px-1.5 py-px text-[10.5px] font-medium",
            check.passed ? "bg-keep/15 text-keep" : "bg-fail/15 text-fail",
          )}
        >
          {check.passed ? "Passed" : "Failed"}
        </span>
        <span className="ml-auto font-mono text-[10px] text-faint">no model involved</span>
      </div>
      <ul className="flex flex-col gap-1">
        {check.checks.map((item) => (
          <li key={item.name} className="flex items-start gap-2 text-[12px]">
            <Pip className={cn("mt-[5px]", item.passed ? "bg-keep" : "bg-fail")} />
            <span className="text-muted">
              <span className="text-text">{item.name.replace(/_/g, " ")}</span>
              {item.detail ? `: ${item.detail}` : ""}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
