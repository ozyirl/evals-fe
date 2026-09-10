"use client";

import { timeAgo } from "@/lib/run";

/**
 * Relative time is read off the clock, so the server's render and the client's
 * hydration can land a minute apart. The difference is cosmetic, and suppressing
 * the warning keeps this out of an effect.
 */
export function TimeAgo({ iso }: { iso: string | null }) {
  if (!iso) return null;
  return <span suppressHydrationWarning>{timeAgo(iso)}</span>;
}
