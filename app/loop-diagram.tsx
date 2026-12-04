"use client";

import type { ReactNode } from "react";
import { CornerFrame, Pip, formatIndex } from "@/components/ui/panel";
import { STAGES, type Stage, type StageStatus } from "@/lib/pipeline";
import { cn } from "@/lib/utils";

/**
 * The closed loop drawn as the design sketch draws it: a first pass that
 * decides, a second pass that generates and judges with a retry loop over the
 * top, and every branch draining into the logger that feeds the eval layer.
 *
 * Desktop gets a fixed-coordinate flowchart (it scrolls sideways inside its
 * panel when narrower than the canvas); phones get the same stages as a list.
 */

export type StageView = {
  status: StageStatus;
  /** One line of run evidence, once the stage has executed. */
  note: string | null;
  latency: string | null;
};

/** Which branches the current run took, so the drawing can light them. */
export type Taken = {
  held: boolean;
  keep: boolean;
  rejected: boolean;
};

const W = 920;
const H = 300;
const NODE_H = 56;
const ROW1 = 68;
const ROW2 = 158;
const ROW3 = 238;

type Box = { x: number; y: number; w: number; h: number };

const BOX: Record<string, Box> = {
  resolve: { x: 0, y: ROW1, w: 84, h: NODE_H },
  assess: { x: 104, y: ROW1, w: 150, h: NODE_H },
  gate: { x: 274, y: ROW1, w: 116, h: NODE_H },
  // The router is a diamond centred in this box.
  route: { x: 408, y: ROW1 - 2, w: 60, h: 60 },
  prompt: { x: 516, y: ROW1, w: 108, h: NODE_H },
  generate: { x: 644, y: ROW1, w: 118, h: NODE_H },
  "llm-qa": { x: 782, y: ROW1, w: 108, h: NODE_H },
  retry: { x: 631, y: 30, w: 144, h: 24 },
  publish: { x: 644, y: ROW2, w: 118, h: NODE_H },
  post: { x: 782, y: ROW2, w: 108, h: NODE_H },
  persist: { x: 440, y: ROW3, w: 120, h: NODE_H },
  passk: { x: 10, y: ROW3, w: 132, h: NODE_H },
  matrix: { x: 156, y: ROW3, w: 134, h: NODE_H },
};

/** Frame around the eval-layer nodes. */
const EVAL_FRAME: Box = { x: 0, y: ROW3 - 10, w: 300, h: NODE_H + 20 };

type EdgeState = "taken" | "live" | "idle";

type Edge = {
  key: string;
  d: string;
  state: EdgeState;
  label?: { text: string; x: number; y: number; align?: "left" | "center" };
};

const ACTIVE: StageStatus[] = ["done", "running", "failed"];

function isActive(status: StageStatus | undefined) {
  return status !== undefined && ACTIVE.includes(status);
}

/** Taken when the stage it leads to ran; live while that stage is running. */
function into(views: Record<string, StageView>, key: string): EdgeState {
  const status = views[key]?.status;
  if (status === "running") return "live";
  return isActive(status) ? "taken" : "idle";
}

function edges(views: Record<string, StageView>, taken: Taken): Edge[] {
  const ran = (key: string) => isActive(views[key]?.status);
  const flag = (on: boolean): EdgeState => (on ? "taken" : "idle");
  const y1 = ROW1 + NODE_H / 2;
  const y2 = ROW2 + NODE_H / 2;
  const y3 = ROW3 + NODE_H / 2;

  return [
    { key: "in-assess", d: `M84 ${y1} H104`, state: into(views, "assess") },
    { key: "assess-gate", d: `M254 ${y1} H274`, state: into(views, "gate") },
    { key: "gate-route", d: `M390 ${y1} H408`, state: into(views, "route") },
    {
      key: "route-prompt",
      d: `M468 ${y1} H516`,
      state: into(views, "prompt"),
      label: { text: "enhance", x: 492, y: y1 - 11 },
    },
    { key: "prompt-gen", d: `M624 ${y1} H644`, state: into(views, "generate") },
    { key: "gen-qa", d: `M762 ${y1} H782`, state: into(views, "llm-qa") },
    // Retry: up out of QA, back over the top into prompting.
    { key: "qa-retry", d: `M836 ${ROW1} V42 H775`, state: into(views, "retry") },
    { key: "retry-prompt", d: `M631 42 H570 V${ROW1}`, state: into(views, "retry") },
    {
      key: "qa-post",
      d: `M836 ${ROW1 + NODE_H} V${ROW2}`,
      state: into(views, "post"),
      label: { text: "pass", x: 844, y: (ROW1 + NODE_H + ROW2) / 2, align: "left" },
    },
    {
      key: "post-out",
      d: `M782 ${y2} H762`,
      state: ran("post") ? into(views, "publish") : "idle",
    },
    {
      key: "keep",
      d: `M438 ${ROW1 + 58} V${y2} H644`,
      state: flag(taken.keep),
      label: { text: "keep", x: 541, y: y2 - 10 },
    },
    {
      key: "held",
      d: `M332 ${ROW1 + NODE_H} V${ROW3 - 16} H480 V${ROW3}`,
      state: flag(taken.held),
      label: { text: "held < 0.6", x: 340, y: 160, align: "left" },
    },
    {
      key: "out-log",
      d: `M703 ${ROW2 + NODE_H} V${y3 - 11} H560`,
      state: ran("publish") ? into(views, "persist") : "idle",
    },
    {
      key: "fail",
      d: `M890 ${y1} H906 V${y3 + 11} H560`,
      state: flag(taken.rejected),
      label: { text: "fail · not published", x: 735, y: y3 + 11 },
    },
    {
      key: "log-eval",
      d: `M440 ${y3} H300`,
      state:
        ran("persist") && (ran("passk") || ran("matrix")) ? "taken" : "idle",
      label: { text: "scores", x: 370, y: y3 - 10 },
    },
  ];
}

const EDGE_STROKE: Record<EdgeState, string> = {
  taken: "var(--color-muted)",
  live: "var(--color-brand)",
  idle: "var(--color-line)",
};

const NODE_STYLE: Record<StageStatus, { box: string; pip: string; title: string }> = {
  idle: { box: "border-line bg-panel", pip: "bg-faint/50", title: "text-muted" },
  running: {
    box: "border-brand/60 bg-brand/[.06]",
    pip: "bg-brand node-running",
    title: "text-text",
  },
  done: { box: "border-line bg-raised", pip: "bg-keep", title: "text-text" },
  skipped: {
    box: "border-dashed border-line bg-ink",
    pip: "bg-line",
    title: "text-faint",
  },
  failed: { box: "border-fail/60 bg-fail/[.06]", pip: "bg-fail", title: "text-text" },
  unbuilt: {
    box: "border-dashed border-line bg-transparent",
    pip: "bg-transparent ring-1 ring-faint",
    title: "text-faint",
  },
};

export const STATUS_TEXT: Record<StageStatus, string> = {
  idle: "idle",
  running: "running",
  done: "ran",
  skipped: "skipped",
  failed: "failed",
  unbuilt: "not built",
};

/** Reading order of the drawing, which is also the numbering on each node. */
const ORDER = [
  "resolve",
  "assess",
  "gate",
  "route",
  "prompt",
  "generate",
  "llm-qa",
  "retry",
  "post",
  "publish",
  "persist",
  "passk",
  "matrix",
];

const INDEX = Object.fromEntries(ORDER.map((key, i) => [key, i + 1]));

const STAGE_BY_KEY = Object.fromEntries(STAGES.map((stage) => [stage.key, stage]));

export function LoopDiagram({
  views,
  taken,
}: {
  views: Record<string, StageView>;
  taken: Taken;
}) {
  const lines = edges(views, taken);

  return (
    <>
      <div className="thin-scroll hidden overflow-x-auto md:block">
        <div
          className="relative mx-auto"
          style={{ width: W, height: H }}
          aria-label="Loop diagram"
          role="group"
        >
          <PassBracket x={0} w={468} label="1st pass · decide" />
          <PassBracket x={516} w={374} label="2nd pass · generate, judge, publish" />

          <div
            className="absolute"
            style={{
              left: EVAL_FRAME.x,
              top: EVAL_FRAME.y,
              width: EVAL_FRAME.w,
              height: EVAL_FRAME.h,
            }}
          >
            <CornerFrame className="size-full">
              <span className="absolute -top-2 left-3 bg-panel px-1 font-mono text-[9.5px] uppercase tracking-[0.14em] text-faint">
                Eval layer · across runs
              </span>
            </CornerFrame>
          </div>

          <svg
            aria-hidden
            className="pointer-events-none absolute inset-0"
            width={W}
            height={H}
            viewBox={`0 0 ${W} ${H}`}
            fill="none"
          >
            <defs>
              {(Object.keys(EDGE_STROKE) as EdgeState[]).map((state) => (
                <marker
                  key={state}
                  id={`arrow-${state}`}
                  viewBox="0 0 8 8"
                  refX="7"
                  refY="4"
                  markerWidth="7"
                  markerHeight="7"
                  orient="auto-start-reverse"
                >
                  <path d="M0 0.5 L7 4 L0 7.5" fill="none" stroke={EDGE_STROKE[state]} strokeWidth="1.2" />
                </marker>
              ))}
            </defs>
            {lines.map((edge) => (
              <path
                key={edge.key}
                d={edge.d}
                stroke={EDGE_STROKE[edge.state]}
                strokeWidth={edge.state === "idle" ? 1 : 1.25}
                strokeDasharray={edge.state === "idle" ? "3 3" : undefined}
                markerEnd={`url(#arrow-${edge.state})`}
              />
            ))}
          </svg>

          {lines.map(
            (edge) =>
              edge.label && (
                <span
                  key={edge.key}
                  className={cn(
                    "absolute -translate-y-1/2 whitespace-nowrap bg-panel px-1 font-mono text-[10px] leading-none",
                    edge.label.align === "left" ? "" : "-translate-x-1/2",
                    edge.state === "idle" ? "text-faint" : "text-text",
                  )}
                  style={{ left: edge.label.x, top: edge.label.y }}
                >
                  {edge.label.text}
                </span>
              ),
          )}

          {ORDER.map((key) => {
            const stage = STAGE_BY_KEY[key];
            const view = views[key];
            if (!stage || !view) return null;
            const box = BOX[key];
            if (key === "route") return <RouterNode key={key} box={box} stage={stage} view={view} />;
            if (key === "retry") return <RetryChip key={key} box={box} stage={stage} view={view} />;
            return <Node key={key} box={box} stage={stage} view={view} />;
          })}
        </div>
      </div>

      <StageList views={views} />
    </>
  );
}

function PassBracket({ x, w, label }: { x: number; w: number; label: string }) {
  return (
    <div
      aria-hidden
      className="absolute top-0 flex h-4 items-start justify-center border-x border-t border-line"
      style={{ left: x, width: w, top: 6 }}
    >
      <span className="-mt-[7px] bg-panel px-1.5 font-mono text-[9.5px] uppercase tracking-[0.14em] text-faint">
        {label}
      </span>
    </div>
  );
}

function NodeMeta({ stage, view, index }: { stage: Stage; view: StageView; index: number }) {
  const style = NODE_STYLE[view.status];
  return (
    <span className="flex items-center gap-1.5">
      <Pip className={style.pip} />
      <span className="font-mono text-[10px] text-faint">{formatIndex(index)}</span>
      {stage.agent && (
        <span className="ml-auto font-mono text-[9.5px] uppercase tracking-[0.08em] text-faint">
          {stage.agent}
        </span>
      )}
    </span>
  );
}

function evidence(view: StageView): ReactNode {
  if (view.note) return view.note;
  if (view.latency) return view.latency;
  return STATUS_TEXT[view.status];
}

function Node({ box, stage, view }: { box: Box; stage: Stage; view: StageView }) {
  const style = NODE_STYLE[view.status];
  return (
    <div
      className={cn(
        "absolute flex flex-col justify-between rounded-[4px] border px-2 py-1.5",
        style.box,
      )}
      style={{ left: box.x, top: box.y, width: box.w, height: box.h }}
      title={`${stage.title}: ${stage.detail}${view.latency ? ` (${view.latency})` : ""}`}
    >
      <NodeMeta stage={stage} view={view} index={INDEX[stage.key]} />
      <span className={cn("truncate text-[12px] font-medium leading-4", style.title)}>
        {stage.title}
      </span>
      <span className="truncate font-mono text-[10px] leading-3 text-faint">
        {evidence(view)}
      </span>
    </div>
  );
}

function RouterNode({ box, stage, view }: { box: Box; stage: Stage; view: StageView }) {
  const style = NODE_STYLE[view.status];
  const size = 44;
  return (
    <div
      className="absolute grid place-items-center"
      style={{ left: box.x, top: box.y, width: box.w, height: box.h }}
      title={`${stage.title}: ${stage.detail}`}
    >
      <span
        aria-hidden
        className={cn("absolute rotate-45 rounded-[3px] border", style.box)}
        style={{ width: size, height: size }}
      />
      <span className="relative flex flex-col items-center gap-0.5">
        <Pip className={style.pip} />
        <span className={cn("text-[11px] font-medium leading-3", style.title)}>
          {stage.title}
        </span>
      </span>
      <span className="sr-only">{evidence(view)}</span>
    </div>
  );
}

function RetryChip({ box, stage, view }: { box: Box; stage: Stage; view: StageView }) {
  const style = NODE_STYLE[view.status];
  return (
    <div
      className={cn(
        "absolute flex items-center gap-1.5 rounded-[4px] border px-2",
        style.box,
      )}
      style={{ left: box.x, top: box.y, width: box.w, height: box.h }}
      title={`${stage.title}: ${stage.detail}`}
    >
      <Pip className={style.pip} />
      <span className="font-mono text-[10px] text-faint">{formatIndex(INDEX[stage.key])}</span>
      <span className={cn("text-[11px] font-medium", style.title)}>{stage.title}</span>
      <span className="ml-auto truncate font-mono text-[10px] text-faint">
        {view.note ?? "≤ k"}
      </span>
    </div>
  );
}

const GROUPS: { label: string; keys: string[] }[] = [
  { label: "1st pass · decide", keys: ["resolve", "assess", "gate", "route"] },
  {
    label: "2nd pass · generate, judge, publish",
    keys: ["prompt", "generate", "llm-qa", "retry", "post", "publish"],
  },
  { label: "Logger and eval layer", keys: ["persist", "passk", "matrix"] },
];

/** The same stages for narrow screens, where a flowchart would be unreadable. */
function StageList({ views }: { views: Record<string, StageView> }) {
  return (
    <div className="flex flex-col gap-3 md:hidden">
      {GROUPS.map((group) => (
        <div key={group.label}>
          <p className="mb-1 font-mono text-[10px] uppercase tracking-[0.14em] text-faint">
            {group.label}
          </p>
          <ol className="divide-y divide-line-soft rounded-[4px] border border-line">
            {group.keys.map((key) => {
              const stage = STAGE_BY_KEY[key];
              const view = views[key];
              if (!stage || !view) return null;
              const style = NODE_STYLE[view.status];
              return (
                <li key={key} className="flex items-center gap-2 px-2.5 py-2">
                  <Pip className={style.pip} />
                  <span className="font-mono text-[10px] text-faint">
                    {formatIndex(INDEX[key])}
                  </span>
                  <span className={cn("min-w-0 truncate text-[12px] font-medium", style.title)}>
                    {stage.title}
                  </span>
                  {stage.agent && (
                    <span className="shrink-0 font-mono text-[9.5px] uppercase text-faint">
                      {stage.agent}
                    </span>
                  )}
                  <span className="ml-auto max-w-[45%] shrink-0 truncate text-right font-mono text-[10px] text-faint">
                    {evidence(view)}
                  </span>
                </li>
              );
            })}
          </ol>
        </div>
      ))}
    </div>
  );
}
