"use client";

import { useState } from "react";

export function HealthCheck() {
  const [result, setResult] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function ping() {
    setLoading(true);
    setResult(null);
    try {
      const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8080";
      const res = await fetch(`${apiUrl}/health`);
      const data = await res.json();
      setResult(JSON.stringify(data));
    } catch {
      setResult("Failed to reach server");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex items-center gap-3 text-sm">
      <button
        onClick={ping}
        disabled={loading}
        className="rounded-full border border-solid border-black/[.08] px-4 py-2 font-medium transition-colors hover:border-transparent hover:bg-black/[.04] disabled:opacity-50 dark:border-white/[.145] dark:hover:bg-[#1a1a1a]"
      >
        {loading ? "Pinging..." : "Ping Server"}
      </button>
      {result && (
        <code className="text-zinc-600 dark:text-zinc-400">{result}</code>
      )}
    </div>
  );
}
