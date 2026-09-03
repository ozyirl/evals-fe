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
  const res = await fetch(`${API_URL}${path}`, {
    ...init,
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...headers,
    },
  });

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

export type ImageQualityAssessment = {
  decision: "ENHANCE" | "KEEP";
  confidence: number;
  scores: {
    lighting: number;
    sharpness: number;
    composition: number;
    background: number;
    color: number;
    overall: number;
  };
  issues: string[];
  reason: string;
};

export type ImageAssessmentResult = {
  label: "ENHANCE" | "KEEP";
  requiresEnhancement: boolean;
  needsReview: boolean;
  assessment: ImageQualityAssessment;
  /** Downstream handler the server dispatched the image to. */
  destination: "enhance" | "keep";
};
