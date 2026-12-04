"use client";

import type { EvalSummary, KPoint, RunOutcome } from "@/lib/api";
import { QA_GOALS } from "@/lib/qa";
import { OUTCOME_LABEL } from "@/lib/run";
import { cn } from "@/lib/utils";
import { Label } from "./assessment-panel";

const OUTCOME_ORDER: RunOutcome[] = [
  "published_enhanced",
  "published_original",
  "held_for_review",
  "rejected",
  "error",
];

const OUTCOME_TEXT: Record<RunOutcome, string> = {
  published_enhanced: "text-keep",
  published_original: "text-keep",
  held_for_review: "text-review",
  rejected: "text-fail",
  error: "text-fail",
};

function percent(rate: number | null): string {
  return rate === null ? "–" : `${Math.round(rate * 100)}%`;
}

/**
 * The cohort view over the signed-in user's runs: how often the loop gets to
 * an accepted image within k attempts, and how the agent's ENHANCE/KEEP
 * decisions hold up against human labels. Both are computed on the server.
 */
export function EvalPanel({
  summary,
  loading,
}: {
  summary: EvalSummary | null;
  loading: boolean;
}) {
  if (!summary) {
    return (
      <p className="px-4 py-10 text-center text-[12px] text-faint">
        {loading
          ? "Loading the eval summary…"
          : "No eval summary. The server did not return one; check the API status in the header."}
      </p>
    );
  }

  return (
    <div className="flex flex-col">
      <RunTallies runs={summary.runs} loading={loading} />
      <PassAtK passAtK={summary.passAtK} />
      <Confusion confusion={summary.confusion} />
      {summary.deciders && <HeadToHead deciders={summary.deciders} />}
      <Outcomes outcomes={summary.outcomes} />
    </div>
  );
}

function RunTallies({ runs, loading }: { runs: EvalSummary["runs"]; loading: boolean }) {
  const items: [number, string, string][] = [
    [runs.total, "runs", "text-text"],
    [runs.enhance, "enhance", "text-enhance"],
    [runs.keep, "keep", "text-keep"],
    [runs.needsReview, "review", "text-review"],
    [runs.failed, "failed", "text-fail"],
  ];

  return (
    <ul className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-line-soft px-4 py-2 text-[11.5px]">
      {items.map(([value, label, tone]) => (
        <li key={label} className="flex items-center gap-1">
          <span className={cn("font-mono tabular-nums", tone)}>{value}</span>
          <span className="text-faint">{label}</span>
        </li>
      ))}
      {loading && <li className="ml-auto font-mono text-[10.5px] text-faint">refreshing</li>}
    </ul>
  );
}

function PassAtK({ passAtK }: { passAtK: EvalSummary["passAtK"] }) {
  const { cohort, overall, goals, thresholds, jevThresholds } = passAtK;

  return (
    <section className="flex flex-col gap-3 border-b border-line-soft p-4">
      <div className="flex items-baseline justify-between gap-3">
        <Label>pass@k · pass % by kth iteration</Label>
        <span className="font-mono text-[10.5px] text-faint">
          n = {cohort} judged run{cohort === 1 ? "" : "s"}
        </span>
      </div>

      {cohort === 0 || overall.length === 0 ? (
        <p className="rounded-[4px] border border-dashed border-line px-3 py-6 text-center text-[12px] leading-5 text-faint">
          No run has a QA-scored candidate yet. pass@k fills in once an ENHANCE
          run gets through generate and LLM QA at least once.
        </p>
      ) : (
        <>
          <ul className="flex flex-col gap-2">
            {overall.map((point) => (
              <KBar key={point.k} point={point} cohort={cohort} />
            ))}
          </ul>

          <div className="thin-scroll overflow-x-auto">
            <table className="w-full border-separate border-spacing-0 text-[11.5px]">
              <caption className="pb-1.5 text-left text-[11px] text-faint">
                Different QA goals, different bars: share of runs meeting each goal by k
              </caption>
              <thead>
                <tr className="text-faint">
                  <th scope="col" className="pb-1.5 text-left font-normal">
                    Goal
                  </th>
                  {overall.map((point) => (
                    <th key={point.k} scope="col" className="pb-1.5 pl-2 text-right font-mono font-normal">
                      k={point.k}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {QA_GOALS.map((goal) => (
                  <tr key={goal.key} title={goal.hint}>
                    <th scope="row" className="border-t border-line-soft py-1.5 text-left font-normal text-muted">
                      {goal.label}
                      <span className="ml-1.5 font-mono text-faint">≥ {thresholds[goal.key]}</span>
                      {jevThresholds && (
                        <span className="ml-1 font-mono text-faint">
                          · Jev ≥ {jevThresholds[goal.key]}
                        </span>
                      )}
                    </th>
                    {overall.map((point) => {
                      const cell = goals[goal.key]?.find((entry) => entry.k === point.k);
                      return (
                        <td
                          key={point.k}
                          className="border-t border-line-soft py-1.5 pl-2 text-right font-mono tabular-nums text-text"
                        >
                          {cell ? percent(cell.rate) : "–"}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <p className="text-[11px] leading-4 text-faint">
            Pass-by-k: the share of judged runs with an accepted candidate
            within the first k attempts. A goal row counts a run once any of
            its first k candidates clears that goal&apos;s threshold. This is a
            cumulative observation of the retry loop, not the independent-sample
            pass@k estimator.
          </p>
        </>
      )}
    </section>
  );
}

function KBar({ point, cohort }: { point: KPoint; cohort: number }) {
  return (
    <li className="flex items-center gap-3">
      <span className="w-8 shrink-0 font-mono text-[11px] text-faint">k={point.k}</span>
      <div className="h-2 flex-1 bg-line-soft">
        <div
          className="h-full bg-keep"
          style={{ width: `${Math.min(100, Math.max(0, point.rate * 100))}%` }}
        />
      </div>
      <span className="w-24 shrink-0 text-right font-mono text-[11px] tabular-nums text-text">
        {percent(point.rate)}
        <span className="text-faint"> · {point.passed}/{cohort}</span>
      </span>
    </li>
  );
}

function Confusion({ confusion }: { confusion: EvalSummary["confusion"] }) {
  const { labelled } = confusion;

  return (
    <section className="flex flex-col gap-3 border-b border-line-soft p-4">
      <div className="flex items-baseline justify-between gap-3">
        <Label>Confusion matrix · agent vs human</Label>
        <span className="font-mono text-[10.5px] text-faint">
          n = {labelled} labelled run{labelled === 1 ? "" : "s"}
        </span>
      </div>

      {labelled === 0 ? (
        <p className="rounded-[4px] border border-dashed border-line px-3 py-6 text-center text-[12px] leading-5 text-faint">
          No human labels yet. Open a run and mark what the decision should
          have been, ENHANCE or KEEP, to start scoring the agent against it.
        </p>
      ) : (
        <>
          <div className="grid grid-cols-[auto_1fr_1fr] gap-1.5 text-[11px]">
            <span />
            <span className="pb-0.5 text-center font-mono text-faint">Human ENHANCE</span>
            <span className="pb-0.5 text-center font-mono text-faint">Human KEEP</span>

            <span className="flex items-center pr-2 font-mono text-faint">Agent ENHANCE</span>
            <Cell value={confusion.truePositive} label="true positive" agree />
            <Cell value={confusion.falsePositive} label="false positive" />

            <span className="flex items-center pr-2 font-mono text-faint">Agent KEEP</span>
            <Cell value={confusion.falseNegative} label="false negative" />
            <Cell value={confusion.trueNegative} label="true negative" agree />
          </div>

          <dl className="grid grid-cols-3 gap-1.5">
            <Metric name="Accuracy" value={confusion.accuracy} hint="Decisions that match the human label." />
            <Metric
              name="Precision"
              value={confusion.precision}
              hint="Of the images the agent sent to enhancement, the share a human agrees needed it."
            />
            <Metric
              name="Recall"
              value={confusion.recall}
              hint="Of the images a human says need enhancement, the share the agent caught."
            />
          </dl>

          <p className="text-[11px] leading-4 text-faint">
            ENHANCE is the positive class. Only runs with both an agent
            decision and a human label are counted.
          </p>
        </>
      )}
    </section>
  );
}

/**
 * Jev against Gemini on the same images. Every Jev run also asks Gemini, so
 * each labelled Jev run scores both deciders on identical inputs; comparing
 * Gemini-run and Jev-run cohorts instead would mix in different images.
 */
function HeadToHead({ deciders }: { deciders: NonNullable<EvalSummary["deciders"]> }) {
  const { headToHead, byDecider } = deciders;
  const { pairs } = headToHead;
  const rows: [string, (c: ConfusionCounts) => string, string][] = [
    ["Accuracy", (c) => percent(c.accuracy), "Calls that match the human label."],
    ["Precision", (c) => percent(c.precision), "Of the ENHANCE calls, the share a human agrees with."],
    ["Recall", (c) => percent(c.recall), "Of the images a human says need it, the share called ENHANCE."],
    ["False positive", (c) => String(c.falsePositive), "Sent to enhancement when a human says keep."],
    ["False negative", (c) => String(c.falseNegative), "Kept when a human says enhance."],
  ];

  return (
    <section className="flex flex-col gap-3 border-b border-line-soft p-4">
      <div className="flex items-baseline justify-between gap-3">
        <Label>Head to head · Jev vs Gemini at the gate</Label>
        <span className="font-mono text-[10.5px] text-faint">
          n = {pairs} paired run{pairs === 1 ? "" : "s"}
        </span>
      </div>

      {pairs === 0 ? (
        <p className="rounded-[4px] border border-dashed border-line px-3 py-6 text-center text-[12px] leading-5 text-faint">
          No labelled Jev runs yet. Run images with the Jev decider, then label
          them: each one scores Jev and Gemini on the same photo.
        </p>
      ) : (
        <>
          <table className="w-full border-separate border-spacing-0 text-[11.5px]">
            <thead>
              <tr className="text-faint">
                <th scope="col" className="pb-1.5 text-left font-normal">
                  Metric
                </th>
                <th scope="col" className="pb-1.5 pl-2 text-right font-mono font-normal">
                  Jev
                </th>
                <th scope="col" className="pb-1.5 pl-2 text-right font-mono font-normal">
                  Gemini
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map(([name, read, hint]) => (
                <tr key={name} title={hint}>
                  <th scope="row" className="border-t border-line-soft py-1.5 text-left font-normal text-muted">
                    {name}
                  </th>
                  <td className="border-t border-line-soft py-1.5 pl-2 text-right font-mono tabular-nums text-text">
                    {read(headToHead.jev)}
                  </td>
                  <td className="border-t border-line-soft py-1.5 pl-2 text-right font-mono tabular-nums text-text">
                    {read(headToHead.gemini)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="text-[11px] leading-4 text-faint">
            The two disagreed on {headToHead.disagreements} of {pairs}. Those
            images are where the labels decide which decider is better.
          </p>
        </>
      )}

      <p className="font-mono text-[10.5px] text-faint">
        Runs by decider: Gemini {byDecider.gemini.runs} · Jev {byDecider.jev.runs}
      </p>
    </section>
  );
}

type ConfusionCounts = EvalSummary["confusion"];

function Cell({ value, label, agree = false }: { value: number; label: string; agree?: boolean }) {
  const tone =
    value === 0
      ? "border-line-soft text-faint"
      : agree
        ? "border-keep/40 bg-keep/[.07] text-keep"
        : "border-fail/40 bg-fail/[.07] text-fail";

  return (
    <div className={cn("flex flex-col items-center gap-1 rounded-[4px] border px-2 py-3", tone)}>
      <span className="font-mono text-xl leading-none tabular-nums">{value}</span>
      <span className="text-[10.5px] text-faint">{label}</span>
    </div>
  );
}

function Metric({ name, value, hint }: { name: string; value: number | null; hint: string }) {
  return (
    <div className="rounded-[4px] border border-line-soft px-2.5 py-2" title={hint}>
      <dt className="text-[10.5px] text-faint">{name}</dt>
      <dd className="font-mono text-sm tabular-nums text-text">{percent(value)}</dd>
    </div>
  );
}

function Outcomes({ outcomes }: { outcomes: EvalSummary["outcomes"] }) {
  return (
    <section className="flex flex-col gap-2 p-4">
      <Label>Outcomes · where each run ended</Label>
      <ul className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11.5px]">
        {OUTCOME_ORDER.map((outcome) => (
          <li key={outcome} className="flex items-center gap-1.5">
            <span className={cn("font-mono tabular-nums", OUTCOME_TEXT[outcome])}>
              {outcomes[outcome] ?? 0}
            </span>
            <span className="text-faint">{OUTCOME_LABEL[outcome]}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
