import type { PipelineEvent } from "./api";

/**
 * The closed loop, stage by stage.
 *
 * `step` matches the name the server writes into `pipeline_events`, so a stage
 * lights up from a real logged hop rather than from a guess on the client.
 * Eval-layer stages are cohort metrics rather than graph nodes: they have no
 * per-run step and take their status from the eval summary instead.
 */
export type StageStatus =
  | "idle"
  | "running"
  | "done"
  | "skipped"
  | "failed"
  /** Designed but with no server step behind it. Nothing uses it today. */
  | "unbuilt";

export type Stage = {
  key: string;
  /**
   * Server step name in `pipeline_events`; several are joined with `|`. Null
   * for a stage that is not a graph node.
   */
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
    title: "Input",
    detail: "Fetch the URL or take the uploaded bytes; validate type and size.",
    pass: "first",
    built: true,
  },
  {
    key: "assess",
    step: "assess_quality",
    title: "Quality understanding",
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
      "Dispatches on the label the agent already decided: ENHANCE enters the second pass, KEEP goes straight to publish.",
    pass: "first",
    built: true,
  },
  {
    key: "prompt",
    step: "prepare_prompt",
    title: "Prompting",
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
      "Writes the run summary and every hop (latency, model, structured output) to Postgres.",
    pass: "first",
    built: true,
  },
  {
    key: "generate",
    step: "enhance_image",
    title: "Generate image",
    agent: "Agent 3",
    detail:
      "Apply the enhancement prompt to the original and produce a candidate image.",
    pass: "second",
    built: true,
    conditional: true,
  },
  {
    key: "llm-qa",
    step: "evaluate_enhancement",
    title: "LLM QA",
    detail:
      "Judge the candidate against the original and the plan; the policy thresholds decide pass or fail.",
    pass: "second",
    built: true,
    conditional: true,
  },
  {
    key: "retry",
    step: "revise_prompt",
    title: "Retry",
    detail:
      "Feed a failed verdict back into prompting and try again, up to k attempts.",
    pass: "second",
    built: true,
    conditional: true,
  },
  {
    key: "post",
    step: "post_process",
    title: "Last QA",
    detail:
      "Post-process the accepted candidate, then run the last deterministic checks before it is allowed out.",
    pass: "second",
    built: true,
    conditional: true,
  },
  {
    key: "publish",
    step: "publish",
    title: "Output",
    detail:
      "Hand the approved image to the catalogue: the enhanced one, or the original when it was kept.",
    pass: "second",
    built: true,
    conditional: true,
  },
  {
    key: "passk",
    step: null,
    title: "pass@k",
    detail: "Share of runs that pass within k iterations, per QA goal.",
    pass: "eval",
    built: true,
  },
  {
    key: "matrix",
    step: null,
    title: "Confusion matrix",
    detail: "Agent decisions scored against human labels.",
    pass: "eval",
    built: true,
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
 * Every hop a stage produced, in start order. Loop stages repeat once per
 * attempt, so a single stage can own several hops.
 */
export function hopsForStage(hops: Hop[], stage: Stage): Hop[] {
  if (!stage.step) return [];
  const steps = stage.step.split("|");
  return hops.filter((hop) => steps.includes(hop.step));
}

/** What the cohort metrics can say; just enough of the eval summary to colour a stage. */
export type EvalCoverage = { cohort: number; labelled: number };

/**
 * Reads each stage's status off the hops that actually ran. A stage that
 * repeated takes the status of its latest hop, unless one is still running.
 *
 * Hops are polled while a run is in flight. Until the first one lands the
 * unconditional first-pass stages read as running; after that only real hops
 * count, so a stage with no hop yet is idle rather than assumed busy.
 */
export function stageStatuses(
  hops: Hop[],
  phase: RunPhase,
  coverage: EvalCoverage | null = null,
): Record<string, StageStatus> {
  const anyHop = hops.length > 0;
  const statuses: Record<string, StageStatus> = {};

  for (const stage of STAGES) {
    if (!stage.built) {
      statuses[stage.key] = "unbuilt";
      continue;
    }

    if (stage.pass === "eval") {
      const count =
        stage.key === "passk" ? coverage?.cohort : coverage?.labelled;
      statuses[stage.key] = count ? "done" : "idle";
      continue;
    }

    const own = hopsForStage(hops, stage);
    const latest = own[own.length - 1];

    if (latest) {
      statuses[stage.key] = own.some((hop) => hop.status === "running")
        ? "running"
        : latest.status === "failed"
          ? "failed"
          : "done";
      continue;
    }

    if (phase === "running")
      statuses[stage.key] = !anyHop && !stage.conditional ? "running" : "idle";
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
  enhance_image: "Generate image",
  store_candidate: "Store candidate",
  evaluate_enhancement: "LLM QA",
  revise_prompt: "Revise prompt",
  post_process: "Post-process & final QA",
  publish: "Publish",
  persist_assessment: "Persist assessment",
  jev_gate: "Jev gate call",
  jev_qa: "Jev QA",
};

/** The one-based attempt a loop hop belongs to, when the server recorded it. */
export function hopIteration(hop: Hop): number | null {
  const value = hop.metadata.iteration;
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

export function stepLabel(step: string): string {
  return STEP_LABELS[step] ?? step.replace(/_/g, " ");
}

export function formatMs(ms: number | null | undefined): string {
  if (ms === null || ms === undefined) return "–";
  if (ms < 1000) return `${ms}ms`;
  return `${(ms / 1000).toFixed(ms < 10_000 ? 2 : 1)}s`;
}
