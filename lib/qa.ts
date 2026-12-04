import type { Decider, QaGoal } from "./api";

/**
 * Mirrors IMAGE_QA_POLICY v1 on the server. A candidate passes only when every
 * goal clears its threshold and the judge was at least this confident.
 */
export const QA_THRESHOLDS: Record<QaGoal, number> = {
  improvement: 0.7,
  editAdherence: 0.8,
  preservation: 0.9,
  artifactFree: 0.9,
};

/**
 * Mirrors IMAGE_QA_JEV_POLICY. Jev's scores are probabilities that each
 * condition holds, a different scale from Gemini's graded scores.
 */
export const JEV_QA_THRESHOLDS: Record<QaGoal, number> = {
  improvement: 0.7,
  editAdherence: 0.7,
  preservation: 0.8,
  artifactFree: 0.6,
};

export const QA_MIN_CONFIDENCE = 0.6;

export function qaThresholds(judge: Decider | undefined): Record<QaGoal, number> {
  return judge === "jev" ? JEV_QA_THRESHOLDS : QA_THRESHOLDS;
}

export const DECIDER_LABEL: Record<Decider, string> = {
  gemini: "Gemini",
  jev: "Jev",
};

export const QA_GOALS: { key: QaGoal; label: string; hint: string }[] = [
  {
    key: "improvement",
    label: "Improvement",
    hint: "Visible net improvement over the original.",
  },
  {
    key: "editAdherence",
    label: "Edit adherence",
    hint: "How completely the requested edits were achieved.",
  },
  {
    key: "preservation",
    label: "Preservation",
    hint: "Fidelity to the original dish, portions and arrangement.",
  },
  {
    key: "artifactFree",
    label: "Artifact-free",
    hint: "No invented detail, distortion, halos or text.",
  },
];
