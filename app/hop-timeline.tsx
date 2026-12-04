"use client";

import { useState } from "react";
import { Pip } from "@/components/ui/panel";
import { BOUNDARY_STEPS, formatMs, stepLabel, type Hop } from "@/lib/pipeline";
import { cn } from "@/lib/utils";

const PIP: Record<Hop["status"], string> = {
  running: "bg-brand node-running",
  completed: "bg-keep",
  failed: "bg-fail",
};

/**
 * Every hop the server logged for this run, in order. This is the logger's
 * record: a paired start and outcome per node, with latency and structured
 * output.
 */
export function HopTimeline({ hops, loading }: { hops: Hop[]; loading: boolean }) {
  const total = hops.find((hop) => hop.step === "image_pipeline")?.latencyMs;
  const longest = Math.max(1, ...hops.map((hop) => hop.latencyMs ?? 0));

  return (
    <div className="flex flex-col">
      <div className="flex h-8 items-center justify-between gap-3 border-b border-line-soft px-3 font-mono text-[10.5px] text-faint">
        <span>{hops.length > 0 ? `${hops.length} hops · pipeline_events` : "pipeline_events"}</span>
        {total !== null && total !== undefined && <span className="text-muted">{formatMs(total)} total</span>}
      </div>

      {loading && hops.length === 0 && (
        <p className="px-3 py-6 text-[12px] text-faint">Loading hops…</p>
      )}
      {!loading && hops.length === 0 && (
        <p className="px-3 py-6 text-[12px] text-faint">
          No hops yet. Start a run and each node appears here as the server logs it.
        </p>
      )}
      <ol className="flex flex-col" aria-live="polite">
        {hops.map((hop) => (
          <HopRow key={hop.hopId} hop={hop} longest={longest} />
        ))}
      </ol>
    </div>
  );
}

function HopRow({ hop, longest }: { hop: Hop; longest: number }) {
  const [open, setOpen] = useState(false);
  const boundary = BOUNDARY_STEPS.has(hop.step);
  const hasDetail = Object.keys(hop.metadata).length > 0 || Boolean(hop.errorMessage);

  const content = (
    <>
      <Pip className={PIP[hop.status]} />
      <span className={cn("shrink-0 text-[12px]", boundary ? "font-medium text-text" : "pl-3 text-muted")}>
        {stepLabel(hop.step)}
      </span>
      <span className="ml-auto flex items-center gap-2">
        <span aria-hidden className="hidden h-1 w-24 bg-line-soft sm:block">
          <span
            className={cn("block h-full", hop.status === "failed" ? "bg-fail/70" : "bg-faint/60")}
            style={{ width: `${((hop.latencyMs ?? 0) / longest) * 100}%` }}
          />
        </span>
        <span className="w-14 shrink-0 text-right font-mono text-[11px] tabular-nums text-faint">
          {formatMs(hop.latencyMs)}
        </span>
      </span>
    </>
  );

  return (
    <li className="border-b border-line-soft last:border-b-0">
      {hasDetail ? (
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen((value) => !value)}
          className="flex w-full items-center gap-3 px-3 py-2 text-left transition-colors hover:bg-raised active:bg-line-soft"
        >
          {content}
        </button>
      ) : (
        <div className="flex w-full items-center gap-3 px-3 py-2">{content}</div>
      )}

      {open && hasDetail && (
        <div className="px-3 pb-3">
          {hop.errorMessage && (
            <p className="mb-2 rounded-[3px] border border-fail/40 bg-fail/[.06] px-2 py-1.5 font-mono text-[11px] text-fail">
              {hop.errorMessage}
            </p>
          )}
          <pre className="thin-scroll max-h-56 overflow-auto rounded-[3px] bg-ink p-2.5 font-mono text-[11px] leading-5 text-muted">
            {JSON.stringify(hop.metadata, null, 2)}
          </pre>
        </div>
      )}
    </li>
  );
}
