"use client";

import type { EvalSummary, KPoint, RunOutcome } from "@/lib/api";
import { QA_GOALS } from "@/lib/qa";
import { OUTCOME_LABEL } from "@/lib/run";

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
  return rate === null ? "—" : `${Math.round(rate * 100)}%`;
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
  return (
    <section className="rounded-xl border border-line bg-panel">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3">
        <div>
          <h2 className="text-sm font-semibold">Eval layer</h2>
          <p className="text-xs text-faint">
            Cohort metrics over your logged runs
            {loading ? " · refreshing" : ""}
          </p>
        </div>
        {summary && <RunTallies runs={summary.runs} />}
      </div>

      {summary ? (
        <>
          <div className="grid divide-y divide-line-soft lg:grid-cols-2 lg:divide-x lg:divide-y-0">
            <PassAtK passAtK={summary.passAtK} />
            <Confusion confusion={summary.confusion} />
          </div>
          <Outcomes outcomes={summary.outcomes} />
        </>
      ) : (
        <p className="px-4 py-8 text-center text-xs text-faint">
          {loading
            ? "Loading the eval summary…"
            : "No eval summary — the server did not return one."}
        </p>
      )}
    </section>
  );
}

function RunTallies({ runs }: { runs: EvalSummary["runs"] }) {
  const items: [number, string, string][] = [
    [runs.total, "runs", "text-muted"],
    [runs.enhance, "enhance", "text-enhance"],
    [runs.keep, "keep", "text-keep"],
    [runs.needsReview, "review", "text-review"],
    [runs.failed, "failed", "text-fail"],
  ];

  return (
    <ul className="flex flex-wrap gap-x-3 gap-y-1 text-[11px]">
      {items.map(([value, label, tone]) => (
        <li key={label} className="flex items-center gap-1">
          <span className={`font-mono ${tone}`}>{value}</span>
          <span className="text-faint">{label}</span>
        </li>
      ))}
    </ul>
  );
}

function PassAtK({ passAtK }: { passAtK: EvalSummary["passAtK"] }) {
  const { cohort, overall, goals, thresholds } = passAtK;

  return (
    <div className="flex flex-col gap-4 p-4">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="text-xs font-semibold">pass@k</h3>
        <span className="font-mono text-[11px] text-faint">
          n = {cohort} judged run{cohort === 1 ? "" : "s"}
        </span>
      </div>

      {cohort === 0 || overall.length === 0 ? (
        <p className="rounded-lg border border-dashed border-line-soft px-3 py-6 text-center text-[12px] leading-5 text-faint">
          No run has a QA-scored candidate yet. pass@k fills in once an ENHANCE
          run gets through the generate → judge loop at least once.
        </p>
      ) : (
        <>
          <ul className="flex flex-col gap-2">
            {overall.map((point) => (
              <KBar key={point.k} point={point} cohort={cohort} />
            ))}
          </ul>

          <div className="thin-scroll overflow-x-auto">
            <table className="w-full border-separate border-spacing-0 text-[11px]">
              <thead>
                <tr className="text-faint">
                  <th className="pb-1.5 text-left font-normal">
                    Goal met by k
                  </th>
                  {overall.map((point) => (
                    <th
                      key={point.k}
                      className="pb-1.5 pl-2 text-right font-mono font-normal"
                    >
                      k={point.k}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {QA_GOALS.map((goal) => (
                  <tr key={goal.key} title={goal.hint}>
                    <td className="border-t border-line-soft py-1.5 text-muted">
                      {goal.label}
                      <span className="ml-1.5 font-mono text-faint">
                        ≥ {thresholds[goal.key]}
                      </span>
                    </td>
                    {overall.map((point) => {
                      const cell = goals[goal.key]?.find(
                        (entry) => entry.k === point.k,
                      );
                      return (
                        <td
                          key={point.k}
                          className="border-t border-line-soft py-1.5 pl-2 text-right font-mono text-muted"
                        >
                          {cell ? percent(cell.rate) : "—"}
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
            cumulative observation of the retry loop, not the
            independent-sample pass@k estimator.
          </p>
        </>
      )}
    </div>
  );
}

function KBar({ point, cohort }: { point: KPoint; cohort: number }) {
  return (
    <li className="flex items-center gap-3">
      <span className="w-8 shrink-0 font-mono text-[11px] text-faint">
        k={point.k}
      </span>
      <div className="h-2 flex-1 rounded-full bg-line-soft">
        <div
          className="h-full rounded-full bg-keep"
          style={{ width: `${Math.min(100, Math.max(0, point.rate * 100))}%` }}
        />
      </div>
      <span className="w-24 shrink-0 text-right font-mono text-[11px] text-muted">
        {percent(point.rate)}
        <span className="text-faint">
          {" "}
          · {point.passed}/{cohort}
        </span>
      </span>
    </li>
  );
}

function Confusion({ confusion }: { confusion: EvalSummary["confusion"] }) {
  const { labelled } = confusion;

  return (
    <div className="flex flex-col gap-4 p-4">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="text-xs font-semibold">Confusion matrix</h3>
        <span className="font-mono text-[11px] text-faint">
          n = {labelled} labelled run{labelled === 1 ? "" : "s"}
        </span>
      </div>

      {labelled === 0 ? (
        <p className="rounded-lg border border-dashed border-line-soft px-3 py-6 text-center text-[12px] leading-5 text-faint">
          No human labels yet. Open a run and mark what the decision should
          have been — ENHANCE or KEEP — to start scoring the agent against it.
        </p>
      ) : (
        <>
          <div className="grid grid-cols-[auto_1fr_1fr] gap-1.5 text-[11px]">
            <span />
            <span className="pb-0.5 text-center text-faint">
              Human: ENHANCE
            </span>
            <span className="pb-0.5 text-center text-faint">Human: KEEP</span>

            <span className="flex items-center pr-2 text-faint">
              Agent: ENHANCE
            </span>
            <Cell value={confusion.truePositive} label="true positive" agree />
            <Cell value={confusion.falsePositive} label="false positive" />

            <span className="flex items-center pr-2 text-faint">
              Agent: KEEP
            </span>
            <Cell value={confusion.falseNegative} label="false negative" />
            <Cell value={confusion.trueNegative} label="true negative" agree />
          </div>

          <dl className="grid grid-cols-3 gap-2">
            <Metric
              name="Accuracy"
              value={confusion.accuracy}
              hint="Decisions that match the human label."
            />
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
    </div>
  );
}

function Cell({
  value,
  label,
  agree = false,
}: {
  value: number;
  label: string;
  agree?: boolean;
}) {
  const tone =
    value === 0
      ? "border-line-soft text-faint"
      : agree
        ? "border-keep/40 bg-keep/[.07] text-keep"
        : "border-fail/40 bg-fail/[.07] text-fail";

  return (
    <div
      className={`flex flex-col items-center gap-0.5 rounded-lg border px-2 py-3 ${tone}`}
    >
      <span className="font-mono text-lg leading-none">{value}</span>
      <span className="text-[10px] text-faint">{label}</span>
    </div>
  );
}

function Metric({
  name,
  value,
  hint,
}: {
  name: string;
  value: number | null;
  hint: string;
}) {
  return (
    <div
      className="rounded-lg border border-line-soft px-2.5 py-2"
      title={hint}
    >
      <dt className="text-[10px] text-faint">{name}</dt>
      <dd className="font-mono text-sm text-text">{percent(value)}</dd>
    </div>
  );
}

function Outcomes({ outcomes }: { outcomes: EvalSummary["outcomes"] }) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-line-soft px-4 py-3 text-[11px]">
      <span className="text-faint">Outcomes</span>
      {OUTCOME_ORDER.map((outcome) => (
        <span key={outcome} className="flex items-center gap-1.5">
          <span className={`font-mono ${OUTCOME_TEXT[outcome]}`}>
            {outcomes[outcome] ?? 0}
          </span>
          <span className="text-faint">{OUTCOME_LABEL[outcome]}</span>
        </span>
      ))}
    </div>
  );
}
