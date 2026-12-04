"use client";

import { useEffect, useState } from "react";
import { Pip } from "@/components/ui/panel";
import { ping } from "@/lib/api";

type State = "checking" | "up" | "down";

const PIP = {
  checking: "bg-faint",
  up: "bg-keep",
  down: "bg-fail",
} as const;

const LABEL = {
  checking: "Checking API",
  up: "API up",
  down: "API down",
} as const;

/** Cheap liveness read on `/health`, so a dead API is obvious before a run. */
export function ServerStatus() {
  const [state, setState] = useState<State>("checking");

  useEffect(() => {
    let active = true;
    const check = async () => {
      const ok = await ping();
      if (active) setState(ok ? "up" : "down");
    };
    void check();
    const timer = setInterval(check, 20_000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, []);

  return (
    <span
      role="status"
      className="hidden items-center gap-2 font-mono text-[10px] uppercase tracking-[0.14em] text-faint sm:inline-flex"
      title="GET /health, every 20 seconds"
    >
      <Pip className={PIP[state]} />
      <span className={state === "down" ? "text-fail" : undefined}>
        {LABEL[state]}
      </span>
    </span>
  );
}
