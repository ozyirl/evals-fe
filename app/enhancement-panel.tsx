"use client";

import { useState } from "react";
import type {
  EnhancementAttempt,
  EnhancementSummary,
  FinalCheck,
  ImageQaResult,
  RunOutcome,
} from "@/lib/api";
import { QA_GOALS, QA_MIN_CONFIDENCE, QA_THRESHOLDS } from "@/lib/qa";
import {
  bestAttempt,
  OUTCOME_LABEL,
  OUTCOME_TONE,
  type ViewRun,
} from "@/lib/run";
import { Prompt } from "./assessment-panel";

/**
 * The second pass for one run: every candidate the enhancer produced, what the
 * judge said about it, and where the run ended up. Scores are drawn against
 * the policy thresholds because those, not the raw numbers, decide a pass.
 */
export function EnhancementPanel({ run }: { run: ViewRun }) {
  // A failed first pass has no result; the assessment panel already says so.
  if (!run.result) return null;

  const { enhancement, outcome, outcomeReason, publishedImageUrl } = run.result;

  return (
    <section className="flex flex-col gap-4 rounded-xl border border-line bg-panel p-4">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-sm font-semibold">Second pass</h2>
        {outcome && (
          <span
            className={`rounded-md px-2.5 py-1 text-xs font-semibold tracking-wide ${OUTCOME_TONE[outcome]}`}
          >
            {OUTCOME_LABEL[outcome]}
          </span>
        )}
        {enhancement && (
          <span className="ml-auto font-mono text-[11px] text-faint">
            {enhancement.provider} · {enhancement.model} ·{" "}
            {enhancement.attempts.length}/{enhancement.maxAttempts} attempts
          </span>
        )}
      </div>

      {outcomeReason && (
        <p className="text-sm leading-6 text-muted">{outcomeReason}</p>
      )}

      {enhancement ? (
        <>
          <BeforeAfter
            original={run.preview}
            enhancement={enhancement}
            publishedImageUrl={publishedImageUrl}
            outcome={outcome}
          />

          {enhancement.attempts.length > 0 ? (
            <ol className="flex flex-col gap-3">
              {enhancement.attempts.map((attempt) => (
                <Attempt
                  key={attempt.iteration}
                  attempt={attempt}
                  accepted={attempt.iteration === enhancement.passedIteration}
                />
              ))}
            </ol>
          ) : (
            <p className="rounded-lg border border-dashed border-line-soft px-3 py-2 text-[11px] text-faint">
              The enhancer was entered but produced no candidate.
            </p>
          )}

          {enhancement.finalCheck && (
            <FinalChecks check={enhancement.finalCheck} />
          )}
        </>
      ) : (
        <NoEnhancement
          outcome={outcome}
          hasReason={Boolean(outcomeReason)}
          publishedImageUrl={publishedImageUrl}
        />
      )}
    </section>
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
      "The agent kept this photo, so nothing was generated — the original went to the catalogue as it is.",
    published_enhanced:
      "An enhanced image was published, but its attempt history was not recorded.",
    held_for_review:
      "Held for a person before any edit was made: a call under the 0.6 confidence gate is never enhanced or published automatically.",
    rejected: "No candidate was accepted, and none was recorded.",
    error:
      "The second pass stopped on an error before a candidate was produced. The hop log has the failing step.",
  };

  return (
    <div className="flex flex-col gap-2 rounded-lg border border-dashed border-line-soft px-3 py-2.5 text-[12px] leading-5 text-faint">
      <p>
        {!outcome
          ? "This run predates the second pass — only the assessment and the prompt were recorded."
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
    ? "Published"
    : candidate
      ? `Candidate · attempt ${candidate.iteration} · not published`
      : "No candidate stored";

  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <Frame src={original} caption="Original" />
      <Frame
        src={after}
        caption={afterCaption}
        tone={published ? "text-keep" : "text-faint"}
      />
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
      {src ? (
        <a href={src} target="_blank" rel="noreferrer" className="block">
          {/* Arbitrary merchant hosts, CDN urls and local blobs all land here;
              next/image would need remotePatterns for each. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={src}
            alt={caption}
            className="aspect-[4/3] w-full rounded-lg border border-line bg-ink object-contain"
          />
        </a>
      ) : (
        <div className="grid aspect-[4/3] w-full place-items-center rounded-lg border border-dashed border-line text-[11px] text-faint">
          no image
        </div>
      )}
      <figcaption className={`truncate font-mono text-[11px] ${tone}`}>
        {caption}
      </figcaption>
    </figure>
  );
}

function attemptState(attempt: EnhancementAttempt): {
  label: string;
  tone: string;
} {
  if (attempt.qa?.passed)
    return { label: "Passed", tone: "bg-keep/15 text-keep" };
  if (attempt.qa?.needsReview)
    return { label: "Needs review", tone: "bg-review/15 text-review" };
  if (attempt.qa) return { label: "Failed", tone: "bg-fail/15 text-fail" };
  if (attempt.error) return { label: "Error", tone: "bg-fail/15 text-fail" };
  return { label: "Not judged", tone: "bg-line-soft text-muted" };
}

function Attempt({
  attempt,
  accepted,
}: {
  attempt: EnhancementAttempt;
  accepted: boolean;
}) {
  const [showPlan, setShowPlan] = useState(false);
  const state = attemptState(attempt);

  return (
    <li
      className={`flex flex-col gap-3 rounded-lg border p-3 ${
        accepted ? "border-keep/40 bg-keep/[.04]" : "border-line bg-raised"
      }`}
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-semibold">
          Attempt {attempt.iteration}
        </span>
        <span
          className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${state.tone}`}
        >
          {state.label}
        </span>
        {accepted && (
          <span className="font-mono text-[10px] text-keep">accepted</span>
        )}
        <span className="ml-auto font-mono text-[10px] text-faint">
          {[
            attempt.mimeType?.replace("image/", ""),
            attempt.byteSize !== null
              ? `${Math.round(attempt.byteSize / 1024)} KB`
              : null,
          ]
            .filter(Boolean)
            .join(" · ")}
        </span>
      </div>

      {attempt.error && (
        <p className="rounded border border-fail/40 bg-fail/[.06] px-2 py-1.5 font-mono text-[11px] text-fail">
          {attempt.error}
        </p>
      )}

      <div className="flex flex-col gap-3 sm:flex-row">
        {attempt.imageUrl ? (
          <a
            href={attempt.imageUrl}
            target="_blank"
            rel="noreferrer"
            className="shrink-0"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={attempt.imageUrl}
              alt={`Candidate from attempt ${attempt.iteration}`}
              className="h-28 w-full rounded-md border border-line bg-ink object-cover sm:w-36"
            />
          </a>
        ) : (
          <div className="grid h-28 w-full shrink-0 place-items-center rounded-md border border-dashed border-line text-[10px] text-faint sm:w-36">
            not stored
          </div>
        )}

        {attempt.qa ? (
          <Verdict qa={attempt.qa} />
        ) : (
          <p className="text-[12px] leading-5 text-faint">
            No QA score for this candidate
            {attempt.error ? "" : " — the judge was never reached"}. An unscored
            attempt never counts as a pass.
          </p>
        )}
      </div>

      <div>
        <button
          type="button"
          onClick={() => setShowPlan((value) => !value)}
          className="rounded border border-line px-2 py-0.5 text-[11px] text-muted transition-colors hover:bg-line-soft"
        >
          {showPlan ? "Hide plan" : "Show plan"}
        </button>
        {showPlan && (
          <div className="mt-2">
            <Prompt
              prompt={attempt.prompt}
              title={
                attempt.iteration === 1
                  ? "Plan used"
                  : "Plan used · revised from the previous verdict"
              }
            />
          </div>
        )}
      </div>
    </li>
  );
}

/** The judge's evidence for one candidate. */
function Verdict({ qa }: { qa: ImageQaResult }) {
  return (
    <div className="flex min-w-0 flex-1 flex-col gap-2.5">
      <div className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
        {QA_GOALS.map((goal) => (
          <ThresholdBar
            key={goal.key}
            label={goal.label}
            hint={goal.hint}
            value={qa.scores[goal.key]}
            threshold={QA_THRESHOLDS[goal.key]}
          />
        ))}
        <ThresholdBar
          label="Judge confidence"
          hint="How sure the judge was. Below the threshold the candidate is held for a person."
          value={qa.confidence}
          threshold={QA_MIN_CONFIDENCE}
          belowTone="bg-review"
          belowText="text-review"
        />
      </div>

      <p className="text-[12px] leading-5 text-muted">{qa.reason}</p>

      <Chips
        label="Violations"
        items={qa.preservationViolations}
        tone="border-fail/40 text-fail"
      />
      <Chips label="Remaining" items={qa.issues} tone="border-line text-muted" />

      {!qa.improved && (
        <p className="font-mono text-[10px] text-faint">
          judge saw no visible net improvement
        </p>
      )}
    </div>
  );
}

/** A 0–1 score against the line it has to clear. */
function ThresholdBar({
  label,
  hint,
  value,
  threshold,
  belowTone = "bg-fail",
  belowText = "text-fail",
}: {
  label: string;
  hint: string;
  value: number;
  threshold: number;
  belowTone?: string;
  belowText?: string;
}) {
  const clears = value >= threshold;

  return (
    <div className="flex flex-col gap-1" title={`${hint} Needs ≥ ${threshold}.`}>
      <div className="flex items-baseline justify-between gap-2 text-[11px]">
        <span className="truncate text-faint">{label}</span>
        <span className={`font-mono ${clears ? "text-muted" : belowText}`}>
          {value.toFixed(2)}
          <span className="text-faint"> / {threshold}</span>
        </span>
      </div>
      <div className="relative h-1.5 rounded-full bg-line-soft">
        <div
          className={`h-full rounded-full ${clears ? "bg-keep" : belowTone}`}
          style={{ width: `${Math.min(100, Math.max(0, value * 100))}%` }}
        />
        <span
          className="absolute top-[-3px] h-[12px] w-px bg-muted"
          style={{ left: `${threshold * 100}%` }}
        />
      </div>
    </div>
  );
}

function Chips({
  label,
  items,
  tone,
}: {
  label: string;
  items: string[];
  tone: string;
}) {
  if (items.length === 0) return null;

  return (
    <div className="flex flex-wrap items-start gap-1.5">
      <span className="pt-0.5 text-[11px] text-faint">{label}</span>
      {items.map((item) => (
        <span
          key={item}
          className={`rounded-md border px-2 py-0.5 text-[11px] ${tone}`}
        >
          {item}
        </span>
      ))}
    </div>
  );
}

/** The deterministic gate between an accepted candidate and the catalogue. */
function FinalChecks({ check }: { check: FinalCheck }) {
  return (
    <div className="flex flex-col gap-2 rounded-lg border border-line bg-raised p-3">
      <div className="flex items-center gap-2">
        <h3 className="text-xs font-semibold">Final check</h3>
        <span
          className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
            check.passed ? "bg-keep/15 text-keep" : "bg-fail/15 text-fail"
          }`}
        >
          {check.passed ? "Passed" : "Failed"}
        </span>
        <span className="ml-auto font-mono text-[10px] text-faint">
          after post-processing · no model involved
        </span>
      </div>
      <ul className="flex flex-col gap-1">
        {check.checks.map((item) => (
          <li key={item.name} className="flex items-start gap-2 text-[12px]">
            <span
              className={`mt-[5px] size-1.5 shrink-0 rounded-full ${
                item.passed ? "bg-keep" : "bg-fail"
              }`}
            />
            <span className="text-muted">
              <span className="text-text">{item.name.replace(/_/g, " ")}</span>
              {item.detail ? ` — ${item.detail}` : ""}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
