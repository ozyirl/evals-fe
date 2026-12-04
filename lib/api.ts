const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8080";

type ApiOptions = Omit<RequestInit, "body"> & {
  token: string | null;
  body?: BodyInit | null;
};

/**
 * Calls the evals server with a Clerk bearer token attached. Every LLM route is
 * guarded, so a missing token comes back as a 401.
 */
export async function apiFetch<T>(
  path: string,
  { token, headers, ...init }: ApiOptions,
): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      ...init,
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...headers,
      },
    });
  } catch {
    // A blocked CORS preflight and a dead server both land here as an opaque
    // "Failed to fetch", which tells the reader nothing.
    throw new Error(
      `Could not reach the evals server at ${API_URL}. Check it is running, and that its CORS_ORIGIN matches this origin.`,
    );
  }

  const payload = await res.json().catch(() => null);

  if (!res.ok) {
    const message =
      payload && typeof payload.message === "string"
        ? payload.message
        : `Request failed with ${res.status}`;
    throw new Error(message);
  }

  return payload as T;
}

export type AssessmentScores = {
  lighting: number;
  sharpness: number;
  composition: number;
  background: number;
  color: number;
  overall: number;
};

export type ImageQualityAssessment = {
  decision: "ENHANCE" | "KEEP";
  confidence: number;
  scores: AssessmentScores;
  issues: string[];
  reason: string;
};

/** The structured "what needs improving" JSON produced by the prompter agent. */
export type EnhancementPrompt = {
  prompt: string;
  edits: {
    issue: string;
    instruction: string;
    priority: "high" | "medium" | "low";
  }[];
  preserve: string[];
  negativePrompt: string;
};

/** Which model's calls the confidence gate and the QA verdict act on. */
export type Decider = "gemini" | "jev";

/** The ENHANCE/KEEP call the confidence gate acted on. */
export type GateRecord = {
  decider: Decider;
  model: string;
  decision: "ENHANCE" | "KEEP";
  confidence: number;
  /** Jev's holistic distribution over the two labels; null for Gemini. */
  probabilities: { ENHANCE: number; KEEP: number } | null;
  /** Jev's probability for each visual defect; these decide its call. */
  defects?: Record<string, number> | null;
  policyVersion?: string;
  /** On a Jev run, Gemini's own call on the same image, for comparison. */
  shadow: {
    decider: "gemini";
    model: string;
    decision: "ENHANCE" | "KEEP";
    confidence: number;
  } | null;
};

/** Where a run ended up once the loop had nothing left to do. */
export type RunOutcome =
  | "published_original"
  | "published_enhanced"
  | "held_for_review"
  | "rejected"
  | "error";

export type QaGoal =
  | "improvement"
  | "editAdherence"
  | "preservation"
  | "artifactFree";

/** The judge's verdict on one candidate, with the policy already applied. */
export type ImageQaResult = {
  runId: string;
  iteration: number;
  passed: boolean;
  needsReview: boolean;
  policyVersion: string;
  confidence: number;
  /** Each 0–1. */
  scores: Record<QaGoal, number>;
  improved: boolean;
  preservationViolations: string[];
  issues: string[];
  reason: string;
  /** Absent on verdicts from before the switch, which were all Gemini's. */
  judge?: Decider;
  /** On a Jev verdict `scores` are Jev's probabilities; these are Gemini's. */
  geminiScores?: Record<QaGoal, number> | null;
};

/** One generated candidate and what the judge made of it. */
export type EnhancementAttempt = {
  /** One-based. */
  iteration: number;
  /** The plan used for this candidate; revised on retries. */
  prompt: EnhancementPrompt;
  /** Null when the candidate could not be stored. */
  imageUrl: string | null;
  mimeType: string | null;
  byteSize: number | null;
  /** Null when generation or the judge call errored. */
  qa: ImageQaResult | null;
  error: string | null;
};

export type FinalCheck = {
  passed: boolean;
  checks: { name: string; passed: boolean; detail: string }[];
};

export type EnhancementSummary = {
  provider: string;
  model: string;
  maxAttempts: number;
  attempts: EnhancementAttempt[];
  passedIteration: number | null;
  finalCheck: FinalCheck | null;
};

export type ImageAssessmentResult = {
  runId: string;
  label: "ENHANCE" | "KEEP";
  requiresEnhancement: boolean;
  needsReview: boolean;
  assessment: ImageQualityAssessment;
  /** Absent from an older server, which only had Gemini. */
  decider?: Decider;
  gate?: GateRecord;
  /** Downstream handler the server dispatched the image to. */
  destination: "enhance" | "keep";
  enhancementPrompt: EnhancementPrompt | null;
  /** Null when the second pass never ran: KEEP, or held before any edit. */
  enhancement: EnhancementSummary | null;
  outcome: RunOutcome;
  outcomeReason: string;
  publishedImageUrl: string | null;
};

/** One `started`/`completed`/`failed` hop record from `pipeline_events`. */
export type PipelineEvent = {
  id: string;
  runId: string;
  userId: string;
  hopId: string;
  step: string;
  status: "started" | "completed" | "failed";
  latencyMs: number | null;
  metadata: Record<string, unknown> | null;
  errorMessage: string | null;
  createdAt: string;
};

/** A persisted run summary. Its `id` is the run id. */
export type AssessmentRow = {
  id: string;
  userId: string;
  source: "url" | "upload";
  imageUrl: string | null;
  fileName: string | null;
  mimeType: string | null;
  byteSize: number | null;
  status: "completed" | "failed";
  decider?: Decider;
  gate?: GateRecord | null;
  label: "ENHANCE" | "KEEP" | null;
  requiresEnhancement: boolean | null;
  needsReview: boolean | null;
  confidence: number | null;
  scores: AssessmentScores | null;
  issues: string[] | null;
  reason: string | null;
  model: string | null;
  latencyMs: number | null;
  errorMessage: string | null;
  enhancementPrompt: EnhancementPrompt | null;
  enhancement: EnhancementSummary | null;
  outcome: RunOutcome | null;
  outcomeReason: string | null;
  publishedImageUrl: string | null;
  /** What a person says the decision should have been. */
  humanLabel: "ENHANCE" | "KEEP" | null;
  humanLabeledAt: string | null;
  createdAt: string;
};

export type KPoint = { k: number; passed: number; rate: number };

/** Cohort metrics over the caller's own runs. */
export type EvalSummary = {
  runs: {
    total: number;
    completed: number;
    failed: number;
    enhance: number;
    keep: number;
    needsReview: number;
  };
  outcomes: Record<RunOutcome, number>;
  passAtK: {
    /** Runs with at least one QA-scored candidate. */
    cohort: number;
    maxK: number;
    /** Pass-by-k: an accepted candidate within the first k iterations. */
    overall: KPoint[];
    goals: Record<QaGoal, KPoint[]>;
    thresholds: Record<QaGoal, number>;
    jevThresholds?: Record<QaGoal, number>;
  };
  /** Agent decision against the human label, with ENHANCE as the positive class. */
  confusion: Confusion;
  /** Absent from an older server. */
  deciders?: {
    /** Each run's own gate call, split by the decider that made it. */
    byDecider: Record<Decider, Confusion & { runs: number }>;
    /** Labelled Jev runs, scored for Jev and for Gemini's shadow call on the same image. */
    headToHead: {
      pairs: number;
      disagreements: number;
      jev: Confusion;
      gemini: Confusion;
    };
  };
};

export type Confusion = {
  labelled: number;
  truePositive: number;
  falsePositive: number;
  falseNegative: number;
  trueNegative: number;
  accuracy: number | null;
  precision: number | null;
  recall: number | null;
};

/**
 * `runId` is minted on the client so the hop log can be polled while the
 * request is still in flight; the server adopts it as the run's id.
 */
export function assessByUrl(
  token: string | null,
  imageUrl: string,
  runId?: string,
  decider: Decider = "gemini",
) {
  return apiFetch<ImageAssessmentResult>("/agent/assess-image", {
    token,
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(runId ? { imageUrl, runId, decider } : { imageUrl, decider }),
  });
}

export function assessByFile(
  token: string | null,
  file: File,
  runId?: string,
  decider: Decider = "gemini",
) {
  const form = new FormData();
  // Field name must stay "file": that is what FileInterceptor expects.
  form.append("file", file);
  if (runId) form.append("runId", runId);
  form.append("decider", decider);
  return apiFetch<ImageAssessmentResult>("/agent/assess-image/file", {
    token,
    method: "POST",
    body: form,
  });
}

/** User-scoped and always live; never served from a cache. */
export function listAssessments(token: string | null) {
  return apiFetch<AssessmentRow[]>("/agent/assessments", {
    token,
    cache: "no-store",
  });
}

export function listEvents(token: string | null, runId: string) {
  return apiFetch<PipelineEvent[]>(`/agent/assessments/${runId}/events`, {
    token,
    cache: "no-store",
  });
}

/** Records, or with `null` clears, the human label a run is scored against. */
export function setHumanLabel(
  token: string | null,
  runId: string,
  label: "ENHANCE" | "KEEP" | null,
) {
  return apiFetch<AssessmentRow>(`/agent/assessments/${runId}/label`, {
    token,
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ label }),
  });
}

/** Which deciders the server can run; Jev needs a TypeSafe key there. */
export function listDeciders(token: string | null) {
  return apiFetch<{ available: Decider[]; default: Decider }>(
    "/agent/deciders",
    { token, cache: "no-store" },
  );
}

export function getEvalSummary(token: string | null) {
  return apiFetch<EvalSummary>("/agent/evals/summary", {
    token,
    cache: "no-store",
  });
}

export async function ping(): Promise<boolean> {
  try {
    const res = await fetch(`${API_URL}/health`, { cache: "no-store" });
    return res.ok;
  } catch {
    return false;
  }
}
