import type { PipelineEvent } from "./api";

/**
 * The closed loop as designed, versus the closed loop as built.
 *
 * `step` matches the name the server writes into `pipeline_events`, so a stage
 * lights up from a real logged hop rather than from a guess on the client.
 * Stages with `built: false` have no server step yet — they stay dimmed so the
 * demo shows the shape of the whole loop without claiming it runs.
 */
export type StageStatus =
  | "idle"
  | "running"
  | "done"
  | "skipped"
  | "failed"
  | "unbuilt";

export type Stage = {
  key: string;
  /** Server step name in `pipeline_events`, or null when not implemented. */
  step: string | null;
  title: string;
  /** Which agent, if the stage is a model call. */
  agent?: string;
  detail: string;
  pass: "first" | "second" | "eval";
  built: boolean;
  /** Only runs on one branch, so its absence is a skip and not a failure. */
  conditional?: boolean;
};

export const STAGES: Stage[] = [
  {
    key: "resolve",
    step: "resolve_image",
    title: "Resolve image",
    detail: "Fetch the URL or take the uploaded bytes; validate type and size.",
    pass: "first",
    built: true,
  },
  {
    key: "assess",
    step: "assess_quality",
    title: "Quality assessment",
    agent: "Agent 1",
    detail:
      "Gemini scores lighting, sharpness, composition, background and color, then decides ENHANCE or KEEP.",
    pass: "first",
    built: true,
  },
  {
    key: "gate",
    step: "label|flag_for_review",
    title: "Confidence gate",
    detail:
      "Under 0.6 confidence the run is flagged for a human instead of auto-labelled.",
    pass: "first",
    built: true,
  },
  {
    key: "route",
    step: "route",
    title: "Router",
    detail:
      "Dispatches on the label the agent already decided. Downstream handlers are still stubs.",
    pass: "first",
    built: true,
  },
  {
    key: "prompt",
    step: "prepare_prompt",
    title: "Prompt generation",
    agent: "Agent 2",
    detail:
      "Turns the assessment into structured edit instructions: what to change, what to preserve, what to avoid.",
    pass: "first",
    built: true,
    conditional: true,
  },
  {
    key: "persist",
    step: "persist_assessment",
    title: "Logger",
    detail:
      "Writes the run summary and every hop — latency, model, structured output — to Postgres.",
    pass: "first",
    built: true,
  },
  {
    key: "generate",
    step: null,
    title: "Generate image",
    agent: "Agent 3",
    detail: "Apply the enhancement prompt and produce a candidate image.",
    pass: "second",
    built: false,
  },
  {
    key: "llm-qa",
    step: null,
    title: "LLM QA",
    detail: "Judge the candidate against the original. Pass, fail, or retry.",
    pass: "second",
    built: false,
  },
  {
    key: "retry",
    step: null,
    title: "Retry loop",
    detail: "Feed a failed verdict back into prompting, up to k attempts.",
    pass: "second",
    built: false,
  },
  {
    key: "post",
    step: null,
    title: "Post-process & final QA",
    detail: "Last check before the image is allowed out.",
    pass: "second",
    built: false,
  },
  {
    key: "publish",
    step: null,
    title: "Publish",
    detail: "Hand the approved image to the catalogue.",
    pass: "second",
    built: false,
  },
  {
    key: "passk",
    step: null,
    title: "pass@k",
    detail: "Share of runs that pass within k iterations, per QA goal.",
    pass: "eval",
    built: false,
  },
  {
    key: "matrix",
    step: null,
    title: "Confusion matrix",
    detail: "Agent decisions scored against human labels.",
    pass: "eval",
    built: false,
  },
];

/** A `started` event paired with its `completed`/`failed` outcome. */
export type Hop = {
  hopId: string;
  step: string;
  status: "running" | "completed" | "failed";
  latencyMs: number | null;
  metadata: Record<string, unknown>;
  errorMessage: string | null;
  startedAt: string;
};

/**
 * Events arrive flat and in timestamp order; a hop is a start plus its outcome.
 * Nesting is implied by ordering, so the outer `image_pipeline` hop is kept
 * separate from the graph nodes it contains.
 */
export function toHops(events: PipelineEvent[]): Hop[] {
  const hops = new Map<string, Hop>();

  for (const event of events) {
    const existing = hops.get(event.hopId);

    if (event.status === "started") {
      hops.set(event.hopId, {
        hopId: event.hopId,
        step: event.step,
        status: "running",
        latencyMs: null,
        metadata: event.metadata ?? {},
        errorMessage: null,
        startedAt: event.createdAt,
      });
      continue;
    }

    hops.set(event.hopId, {
      hopId: event.hopId,
      step: event.step,
      status: event.status,
      latencyMs: event.latencyMs,
      metadata: { ...(existing?.metadata ?? {}), ...(event.metadata ?? {}) },
      errorMessage: event.errorMessage,
      startedAt: existing?.startedAt ?? event.createdAt,
    });
  }

  return [...hops.values()];
}

/** Steps that frame a run rather than doing work inside the graph. */
export const BOUNDARY_STEPS = new Set([
  "image_pipeline",
  "upload_pipeline",
  "upload_image",
  "store_image",
]);

export type RunPhase = "idle" | "running" | "finished";

/**
 * Reads each stage's status off the hops that actually ran. While a run is in
 * flight the server has not reported anything yet, so built first-pass stages
 * show as running rather than pretending to know which node is executing.
 */
export function stageStatuses(
  hops: Hop[],
  phase: RunPhase,
): Record<string, StageStatus> {
  const byStep = new Map<string, Hop>();
  for (const hop of hops) byStep.set(hop.step, hop);

  const statuses: Record<string, StageStatus> = {};

  for (const stage of STAGES) {
    if (!stage.built) {
      statuses[stage.key] = "unbuilt";
      continue;
    }

    const hop = stage.step
      ?.split("|")
      .map((step) => byStep.get(step))
      .find(Boolean);

    if (hop) {
      statuses[stage.key] =
        hop.status === "failed"
          ? "failed"
          : hop.status === "running"
            ? "running"
            : "done";
      continue;
    }

    if (phase === "running") statuses[stage.key] = "running";
    else if (phase === "finished")
      statuses[stage.key] = stage.conditional ? "skipped" : "idle";
    else statuses[stage.key] = "idle";
  }

  return statuses;
}

/** Which side of the confidence gate a run came down on. */
export function gateBranch(hops: Hop[]): "label" | "flag_for_review" | null {
  if (hops.some((hop) => hop.step === "flag_for_review")) return "flag_for_review";
  if (hops.some((hop) => hop.step === "label")) return "label";
  return null;
}

const STEP_LABELS: Record<string, string> = {
  image_pipeline: "Pipeline",
  upload_pipeline: "Upload pipeline",
  upload_image: "Upload to CDN",
  store_image: "Store image",
  resolve_image: "Resolve image",
  assess_quality: "Assess quality",
  label: "Label",
  flag_for_review: "Flag for review",
  route: "Route",
  prepare_prompt: "Prepare prompt",
  persist_assessment: "Persist assessment",
};

export function stepLabel(step: string): string {
  return STEP_LABELS[step] ?? step.replace(/_/g, " ");
}

export function formatMs(ms: number | null | undefined): string {
  if (ms === null || ms === undefined) return "—";
  if (ms < 1000) return `${ms}ms`;
  return `${(ms / 1000).toFixed(ms < 10_000 ? 2 : 1)}s`;
}
