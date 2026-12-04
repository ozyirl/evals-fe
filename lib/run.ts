import type {
  AssessmentRow,
  EnhancementAttempt,
  EnhancementSummary,
  ImageAssessmentResult,
  RunOutcome,
} from "./api";

/**
 * A run's result as the panels read it. Rows written before the second pass
 * existed carry no outcome, so it is nullable here even though a fresh
 * response always has one.
 */
export type RunResult = Omit<
  ImageAssessmentResult,
  "outcome" | "outcomeReason"
> & {
  outcome: RunOutcome | null;
  outcomeReason: string | null;
};

/** Everything the panels need about one run, whether it just ran or was loaded from history. */
export type ViewRun = {
  runId: string;
  result: RunResult | null;
  /** What a person says the decision should have been; scored in the confusion matrix. */
  humanLabel: "ENHANCE" | "KEEP" | null;
  errorMessage: string | null;
  source: "url" | "upload";
  /** Remote URL when there is one; a local object URL for a fresh upload. */
  preview: string | null;
  title: string;
  model: string | null;
  latencyMs: number | null;
  createdAt: string | null;
};

/** A run that has just come back from the server, so the row is not written yet. */
export function fromResult(
  result: ImageAssessmentResult,
  source: "url" | "upload",
  preview: string | null,
  title: string,
  model: string | null,
): ViewRun {
  return {
    runId: result.runId,
    // An older server omits the second-pass fields entirely.
    result: {
      ...result,
      enhancement: result.enhancement ?? null,
      outcome: result.outcome ?? null,
      outcomeReason: result.outcomeReason ?? null,
      publishedImageUrl: result.publishedImageUrl ?? null,
    },
    humanLabel: null,
    errorMessage: null,
    source,
    preview,
    title,
    model,
    latencyMs: null,
    createdAt: new Date().toISOString(),
  };
}

/**
 * Rebuilds a run from its persisted summary. Failed runs keep their error and
 * carry no assessment; they stay in history because a rejected URL or a model
 * error is a signal too.
 */
export function fromRow(row: AssessmentRow): ViewRun {
  const complete =
    row.status === "completed" &&
    row.label !== null &&
    row.confidence !== null &&
    row.scores !== null;

  return {
    runId: row.id,
    result: complete
      ? {
          runId: row.id,
          label: row.label!,
          requiresEnhancement: row.requiresEnhancement ?? false,
          needsReview: row.needsReview ?? false,
          destination: row.requiresEnhancement ? "enhance" : "keep",
          decider: row.decider ?? "gemini",
          gate: row.gate ?? undefined,
          assessment: {
            decision: row.label!,
            confidence: row.confidence!,
            scores: row.scores!,
            issues: row.issues ?? [],
            reason: row.reason ?? "",
          },
          enhancementPrompt: row.enhancementPrompt,
          enhancement: row.enhancement ?? null,
          outcome: row.outcome ?? null,
          outcomeReason: row.outcomeReason ?? null,
          publishedImageUrl: row.publishedImageUrl ?? null,
        }
      : null,
    humanLabel: row.humanLabel ?? null,
    errorMessage: row.errorMessage,
    source: row.source,
    preview: row.imageUrl,
    title: rowTitle(row),
    model: row.model,
    latencyMs: row.latencyMs,
    createdAt: row.createdAt,
  };
}

/**
 * The candidate worth showing as "after" when nothing was published: the one
 * that passed, else the latest that was stored.
 */
export function bestAttempt(
  enhancement: EnhancementSummary,
): EnhancementAttempt | null {
  const passed = enhancement.attempts.find(
    (attempt) => attempt.iteration === enhancement.passedIteration,
  );
  if (passed?.imageUrl) return passed;
  return (
    [...enhancement.attempts].reverse().find((attempt) => attempt.imageUrl) ??
    null
  );
}

export const OUTCOME_LABEL: Record<RunOutcome, string> = {
  published_enhanced: "Published · enhanced",
  published_original: "Published · original",
  held_for_review: "Held for review",
  rejected: "Rejected",
  error: "Error",
};

/** Tailwind text/background pair per outcome, from the theme tokens. */
export const OUTCOME_TONE: Record<RunOutcome, string> = {
  published_enhanced: "bg-keep/15 text-keep",
  published_original: "bg-keep/15 text-keep",
  held_for_review: "bg-review/15 text-review",
  rejected: "bg-fail/15 text-fail",
  error: "bg-fail/15 text-fail",
};

export function rowTitle(row: AssessmentRow): string {
  if (row.fileName) return row.fileName;
  if (row.imageUrl) {
    try {
      const url = new URL(row.imageUrl);
      return url.pathname.split("/").filter(Boolean).pop() ?? url.hostname;
    } catch {
      return row.imageUrl;
    }
  }
  return row.source === "upload" ? "Upload" : "Image";
}

export function timeAgo(iso: string | null): string {
  if (!iso) return "";
  const seconds = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (seconds < 60) return "just now";
  const minutes = seconds / 60;
  if (minutes < 60) return `${Math.floor(minutes)}m ago`;
  const hours = minutes / 60;
  if (hours < 24) return `${Math.floor(hours)}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}
