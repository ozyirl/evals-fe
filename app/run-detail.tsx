"use client";

import { Panel, PanelHeader, Pip, Segmented } from "@/components/ui/panel";
import type { Hop, RunPhase } from "@/lib/pipeline";
import type { ViewRun } from "@/lib/run";
import { cn } from "@/lib/utils";
import { AssessmentPanel } from "./assessment-panel";
import { EnhancementPanel } from "./enhancement-panel";
import { HopTimeline } from "./hop-timeline";

export type RunTab = "decision" | "second" | "hops";
export type HumanLabel = "ENHANCE" | "KEEP";

const TABS: { value: RunTab; label: string }[] = [
  { value: "decision", label: "Decision" },
  { value: "second", label: "Second pass" },
  { value: "hops", label: "Hops" },
];

/**
 * One run, read three ways: the first-pass decision, the second-pass attempts,
 * and the raw hop log. The human label sits above the tabs because it scores
 * the whole run, whichever tab is open.
 */
export function RunDetail({
  run,
  phase,
  hops,
  eventsLoading,
  error,
  tab,
  onTab,
  labelPending,
  onLabel,
  index,
  className,
}: {
  run: ViewRun | null;
  phase: RunPhase;
  hops: Hop[];
  eventsLoading: boolean;
  error: string | null;
  tab: RunTab;
  onTab: (tab: RunTab) => void;
  labelPending: boolean;
  onLabel: (label: HumanLabel | null) => void;
  index?: number;
  className?: string;
}) {
  const running = phase === "running";

  return (
    <Panel className={cn("min-h-0", className)}>
      <PanelHeader
        title={run ? run.title : running ? "Run in flight" : "Run"}
        index={index}
        label="Run"
        aside={
          <div role="tablist" aria-label="Run detail" className="flex shrink-0 rounded-[4px] border border-line p-0.5">
            {TABS.map((item) => {
              const active = item.value === tab;
              return (
                <button
                  key={item.value}
                  type="button"
                  role="tab"
                  id={`run-tab-${item.value}`}
                  aria-selected={active}
                  aria-controls="run-tabpanel"
                  onClick={() => onTab(item.value)}
                  className={cn(
                    "rounded-[3px] px-2 py-0.5 text-[11px] font-medium transition-colors",
                    active
                      ? "bg-brand/15 text-brand ring-1 ring-inset ring-brand/50"
                      : "text-faint hover:bg-raised hover:text-text",
                  )}
                >
                  {item.label}
                  {item.value === "hops" && hops.length > 0 && (
                    <span className="ml-1 font-mono text-[10px] opacity-80">{hops.length}</span>
                  )}
                </button>
              );
            })}
          </div>
        }
      />

      {run && <RunStrip run={run} pending={labelPending} onLabel={onLabel} />}

      {error && (
        <p role="alert" className="shrink-0 border-b border-fail/30 bg-fail/[.06] px-3 py-2 text-[12px] text-fail">
          {error}
        </p>
      )}

      <div
        id="run-tabpanel"
        role="tabpanel"
        aria-labelledby={`run-tab-${tab}`}
        className="thin-scroll min-h-0 flex-1 overflow-y-auto"
      >
        {tab === "hops" ? (
          <HopTimeline hops={hops} loading={eventsLoading} />
        ) : run ? (
          tab === "decision" ? (
            <AssessmentPanel run={run} />
          ) : (
            <EnhancementPanel run={run} />
          )
        ) : (
          <Empty running={running} onHops={() => onTab("hops")} />
        )}
      </div>
    </Panel>
  );
}

function Empty({ running, onHops }: { running: boolean; onHops: () => void }) {
  return (
    <div className="flex h-full min-h-40 flex-col items-center justify-center gap-2 px-6 py-8 text-center">
      {running ? (
        <>
          <p className="flex items-center gap-2 text-[13px] text-muted">
            <Pip className="bg-brand node-running" />
            The loop is running
          </p>
          <p className="max-w-sm text-[12px] leading-5 text-faint">
            The diagram follows the server as each node reports. A run that
            enters the retry loop can take a minute.
          </p>
          <button type="button" onClick={onHops} className="text-[12px] text-brand underline underline-offset-2 hover:brightness-110">
            Watch the hop log
          </button>
        </>
      ) : (
        <>
          <p className="text-[13px] text-muted">No run selected</p>
          <p className="max-w-sm text-[12px] leading-5 text-faint">
            Run a food photo from Input, or pick an earlier run from Runs, to
            fill the diagram and this panel.
          </p>
        </>
      )}
    </div>
  );
}

/** Thumbnail, id and the human label that scores this run in the confusion matrix. */
function RunStrip({
  run,
  pending,
  onLabel,
}: {
  run: ViewRun;
  pending: boolean;
  onLabel: (label: HumanLabel | null) => void;
}) {
  const agent = run.result?.label ?? null;

  return (
    <div className="flex shrink-0 flex-wrap items-center gap-3 border-b border-line-soft px-3 py-2">
      {run.preview ? (
        // Remote merchant URLs and local blobs both land here; next/image would
        // need remotePatterns for every host a user pastes.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={run.preview}
          alt=""
          width={40}
          height={40}
          className="size-10 shrink-0 rounded-[3px] border border-line object-cover"
        />
      ) : (
        <span className="grid size-10 shrink-0 place-items-center rounded-[3px] border border-dashed border-line font-mono text-[9px] text-faint">
          none
        </span>
      )}
      <p className="min-w-0 flex-1 truncate font-mono text-[10.5px] text-faint">
        run {run.runId}
      </p>

      {/* Only a run with an agent decision can be scored against a label. */}
      {agent && (
        <div className="flex flex-wrap items-center justify-end gap-x-3 gap-y-1">
          <span className="font-mono text-[10.5px]">
            {run.humanLabel === null ? (
              <span className="text-faint">unlabelled</span>
            ) : run.humanLabel === agent ? (
              <span className="text-keep">agrees with agent</span>
            ) : (
              <span className="text-fail">disagrees · agent said {agent}</span>
            )}
          </span>
          <span className="flex items-center gap-2">
            <span className="text-[11px] text-faint">Human label</span>
            <Segmented
              label="Human label"
              value={run.humanLabel}
              disabled={pending}
              options={[
                { value: "ENHANCE", label: "ENHANCE", title: "Mark that this photo should be enhanced. Click again to clear." },
                { value: "KEEP", label: "KEEP", title: "Mark that this photo should be kept. Click again to clear." },
              ]}
              onChange={(value) => onLabel(run.humanLabel === value ? null : value)}
            />
          </span>
        </div>
      )}
    </div>
  );
}
