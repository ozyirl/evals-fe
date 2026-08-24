"use client";

import { useAuth } from "@clerk/nextjs";
import { useEffect, useRef, useState } from "react";
import { apiFetch, type ImageAssessmentResult } from "@/lib/api";

type Mode = "url" | "file";

const SCORE_LABELS = [
  ["lighting", "Lighting"],
  ["sharpness", "Sharpness"],
  ["composition", "Composition"],
  ["background", "Background"],
  ["color", "Color"],
  ["overall", "Overall"],
] as const;

export function AssessImage() {
  const { getToken } = useAuth();
  const [mode, setMode] = useState<Mode>("url");
  const [imageUrl, setImageUrl] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [result, setResult] = useState<ImageAssessmentResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  // Object URLs leak until revoked; the ref lets us drop the previous one
  // whenever the selection changes and on unmount.
  const previewRef = useRef<string | null>(null);

  useEffect(
    () => () => {
      if (previewRef.current) URL.revokeObjectURL(previewRef.current);
    },
    [],
  );

  function selectFile(next: File | null) {
    if (previewRef.current) URL.revokeObjectURL(previewRef.current);
    previewRef.current = next ? URL.createObjectURL(next) : null;
    setFile(next);
    setPreview(previewRef.current);
    setResult(null);
    setError(null);
  }

  function switchMode(next: Mode) {
    setMode(next);
    setResult(null);
    setError(null);
  }

  async function assess() {
    setLoading(true);
    setResult(null);
    setError(null);

    try {
      const token = await getToken();

      const response =
        mode === "url"
          ? await apiFetch<ImageAssessmentResult>("/agent/assess-image", {
              token,
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ imageUrl }),
            })
          : await assessFile(token);

      setResult(response);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setLoading(false);
    }
  }

  async function assessFile(token: string | null) {
    if (!file) throw new Error("Pick an image first");
    const form = new FormData();
    // Field name must stay "file" — that is what FileInterceptor expects.
    form.append("file", file);
    return apiFetch<ImageAssessmentResult>("/agent/assess-image/file", {
      token,
      method: "POST",
      body: form,
    });
  }

  const canSubmit = mode === "url" ? imageUrl.trim().length > 0 : file !== null;

  return (
    <section className="flex w-full flex-col gap-4 rounded-2xl border border-black/[.08] p-5 dark:border-white/[.145]">
      <div className="flex flex-col gap-1">
        <h2 className="text-base font-semibold text-black dark:text-zinc-50">
          Food photo quality
        </h2>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          Assess whether a menu photo needs enhancement before customers see it.
        </p>
      </div>

      <div className="flex gap-2 text-sm">
        {(["url", "file"] as const).map((value) => (
          <button
            key={value}
            type="button"
            onClick={() => switchMode(value)}
            className={`rounded-full border px-4 py-1.5 font-medium transition-colors ${
              mode === value
                ? "border-transparent bg-foreground text-background"
                : "border-black/[.08] hover:bg-black/[.04] dark:border-white/[.145] dark:hover:bg-[#1a1a1a]"
            }`}
          >
            {value === "url" ? "From URL" : "Upload"}
          </button>
        ))}
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        {mode === "url" ? (
          <input
            type="url"
            value={imageUrl}
            onChange={(event) => setImageUrl(event.target.value)}
            placeholder="https://example.com/burger.jpg"
            className="flex-1 rounded-full border border-black/[.08] px-4 py-2 text-sm outline-none focus:border-zinc-400 dark:border-white/[.145] dark:bg-transparent"
          />
        ) : (
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={(event) => selectFile(event.target.files?.[0] ?? null)}
            className="flex-1 text-sm text-zinc-600 file:mr-3 file:rounded-full file:border file:border-black/[.08] file:bg-transparent file:px-4 file:py-1.5 file:text-sm file:font-medium dark:text-zinc-400 dark:file:border-white/[.145]"
          />
        )}

        <button
          type="button"
          onClick={assess}
          disabled={loading || !canSubmit}
          className="rounded-full bg-foreground px-5 py-2 text-sm font-medium text-background transition-colors hover:bg-[#383838] disabled:opacity-50 dark:hover:bg-[#ccc]"
        >
          {loading ? "Assessing..." : "Assess"}
        </button>
      </div>

      {preview && mode === "file" && (
        // Local blob preview — next/image would need remotePatterns config.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={preview}
          alt="Selected food photo"
          className="max-h-48 w-fit rounded-lg object-contain"
        />
      )}

      {error && (
        <p className="text-sm text-red-600 dark:text-red-400">{error}</p>
      )}

      {result && <Assessment result={result} />}
    </section>
  );
}

function Assessment({ result }: { result: ImageAssessmentResult }) {
  const { assessment } = result;

  return (
    <div className="flex flex-col gap-3 rounded-xl bg-zinc-50 p-4 dark:bg-[#0f0f0f]">
      <div className="flex flex-wrap items-center gap-2">
        <span
          className={`rounded-full px-3 py-1 text-xs font-semibold uppercase tracking-wide ${
            result.requiresEnhancement
              ? "bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200"
              : "bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200"
          }`}
        >
          {result.label}
        </span>
        <span className="text-xs text-zinc-600 dark:text-zinc-400">
          {Math.round(assessment.confidence * 100)}% confident
        </span>
        {result.needsReview && (
          <span className="rounded-full bg-zinc-200 px-3 py-1 text-xs font-medium text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
            Needs review
          </span>
        )}
      </div>

      <p className="text-sm text-zinc-700 dark:text-zinc-300">
        {assessment.reason}
      </p>

      <dl className="grid grid-cols-2 gap-x-6 gap-y-1.5 text-xs sm:grid-cols-3">
        {SCORE_LABELS.map(([key, label]) => (
          <div key={key} className="flex items-center justify-between gap-2">
            <dt className="text-zinc-600 dark:text-zinc-400">{label}</dt>
            <dd className="font-mono font-medium text-black dark:text-zinc-100">
              {assessment.scores[key]}/10
            </dd>
          </div>
        ))}
      </dl>

      {assessment.issues.length > 0 && (
        <ul className="flex flex-wrap gap-1.5">
          {assessment.issues.map((issue) => (
            <li
              key={issue}
              className="rounded-full border border-black/[.08] px-2.5 py-0.5 text-xs text-zinc-600 dark:border-white/[.145] dark:text-zinc-400"
            >
              {issue}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
