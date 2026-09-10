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

export type ImageAssessmentResult = {
  runId: string;
  label: "ENHANCE" | "KEEP";
  requiresEnhancement: boolean;
  needsReview: boolean;
  assessment: ImageQualityAssessment;
  /** Downstream handler the server dispatched the image to. */
  destination: "enhance" | "keep";
  enhancementPrompt: EnhancementPrompt | null;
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
  createdAt: string;
};

export function assessByUrl(token: string | null, imageUrl: string) {
  return apiFetch<ImageAssessmentResult>("/agent/assess-image", {
    token,
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ imageUrl }),
  });
}

export function assessByFile(token: string | null, file: File) {
  const form = new FormData();
  // Field name must stay "file" — that is what FileInterceptor expects.
  form.append("file", file);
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

export async function ping(): Promise<boolean> {
  try {
    const res = await fetch(`${API_URL}/health`, { cache: "no-store" });
    return res.ok;
  } catch {
    return false;
  }
}
