"use client";

import { useEffect, useState } from "react";
import { ping } from "@/lib/api";

type State = "checking" | "up" | "down";

const DOT = {
  checking: "bg-faint",
  up: "bg-keep",
  down: "bg-fail",
} as const;

const LABEL = {
  checking: "Checking",
  up: "Server up",
  down: "Server down",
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
      className="hidden items-center gap-2 rounded-lg border border-line px-2.5 py-1.5 text-xs text-muted sm:inline-flex"
      title="GET /health"
    >
      <span className={`size-1.5 rounded-full ${DOT[state]}`} />
      {LABEL[state]}
    </span>
  );
}
