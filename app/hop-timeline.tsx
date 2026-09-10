"use client";

import { useState } from "react";
import {
  BOUNDARY_STEPS,
  formatMs,
  stepLabel,
  type Hop,
} from "@/lib/pipeline";

const DOT: Record<Hop["status"], string> = {
  running: "bg-brand node-running",
  completed: "bg-keep",
  failed: "bg-fail",
};

/**
 * Every hop the server logged for this run, in order. This is the eval record:
 * a paired start and outcome per node, with latency and structured output.
 */
export function HopTimeline({
  hops,
  loading,
}: {
  hops: Hop[];
  loading: boolean;
}) {
  const total = hops.find((hop) => hop.step === "image_pipeline")?.latencyMs;
  const longest = Math.max(1, ...hops.map((hop) => hop.latencyMs ?? 0));

  return (
    <section className="flex min-h-0 flex-col rounded-xl border border-line bg-panel">
      <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
        <div>
          <h2 className="text-sm font-semibold">Hop log</h2>
          <p className="text-xs text-faint">
            {hops.length > 0
              ? `${hops.length} hops · pipeline_events`
              : "pipeline_events"}
          </p>
        </div>
        {total !== null && total !== undefined && (
          <span className="rounded-md bg-line-soft px-2 py-1 font-mono text-[11px] text-muted">
            {formatMs(total)} total
          </span>
        )}
      </div>

      <div className="thin-scroll flex-1 overflow-y-auto">
        {loading && hops.length === 0 && (
          <p className="px-4 py-6 text-xs text-faint">Loading hops…</p>
        )}
        {!loading && hops.length === 0 && (
          <p className="px-4 py-6 text-xs text-faint">
            No hops yet. Run an image to fill this in.
          </p>
        )}
        <ol className="flex flex-col">
          {hops.map((hop) => (
            <HopRow key={hop.hopId} hop={hop} longest={longest} />
          ))}
        </ol>
      </div>
    </section>
  );
}

function HopRow({ hop, longest }: { hop: Hop; longest: number }) {
  const [open, setOpen] = useState(false);
  const boundary = BOUNDARY_STEPS.has(hop.step);
  const hasDetail = Object.keys(hop.metadata).length > 0 || hop.errorMessage;

  return (
    <li className="border-b border-line-soft last:border-b-0">
      <button
        type="button"
        onClick={() => hasDetail && setOpen((value) => !value)}
        className={`flex w-full items-center gap-3 px-4 py-2.5 text-left transition-colors ${
          hasDetail ? "hover:bg-raised" : "cursor-default"
        }`}
      >
        <span className={`size-1.5 shrink-0 rounded-full ${DOT[hop.status]}`} />
        <span
          className={`shrink-0 text-[12px] ${
            boundary ? "font-medium text-text" : "pl-3 text-muted"
          }`}
        >
          {stepLabel(hop.step)}
        </span>

        <span className="ml-auto flex items-center gap-2">
          <span className="hidden h-1 w-24 rounded-full bg-line-soft sm:block">
            <span
              className={`block h-full rounded-full ${
                hop.status === "failed" ? "bg-fail/60" : "bg-line"
              }`}
              style={{
                width: `${((hop.latencyMs ?? 0) / longest) * 100}%`,
              }}
            />
          </span>
          <span className="w-14 shrink-0 text-right font-mono text-[11px] text-faint">
            {formatMs(hop.latencyMs)}
          </span>
        </span>
      </button>

      {open && hasDetail && (
        <div className="px-4 pb-3">
          {hop.errorMessage && (
            <p className="mb-2 rounded border border-fail/40 bg-fail/[.06] px-2 py-1.5 font-mono text-[11px] text-fail">
              {hop.errorMessage}
            </p>
          )}
          <pre className="thin-scroll max-h-56 overflow-auto rounded bg-ink p-2.5 font-mono text-[11px] leading-5 text-muted">
            {JSON.stringify(hop.metadata, null, 2)}
          </pre>
        </div>
      )}
    </li>
  );
}
