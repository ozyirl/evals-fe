"use client";

import { useEffect, useRef, useState } from "react";

/** Mirrors MAX_IMAGE_BYTES and SUPPORTED_IMAGE_TYPES on the server. */
const MAX_BYTES = 10 * 1024 * 1024;
const ACCEPTED = ["image/jpeg", "image/png", "image/webp"];

export type RunInput =
  | { kind: "url"; imageUrl: string; preview: string; title: string }
  | { kind: "upload"; file: File; preview: string; title: string };

type Mode = "url" | "upload";

export function SourcePanel({
  running,
  onRun,
}: {
  running: boolean;
  onRun: (input: RunInput) => void;
}) {
  const [mode, setMode] = useState<Mode>("url");
  const [imageUrl, setImageUrl] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [invalid, setInvalid] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  // Object URLs leak until revoked; the ref drops the previous one whenever the
  // selection changes and on unmount.
  const previewRef = useRef<string | null>(null);

  useEffect(
    () => () => {
      if (previewRef.current) URL.revokeObjectURL(previewRef.current);
    },
    [],
  );

  function selectFile(next: File | null) {
    setInvalid(null);
    if (next && !ACCEPTED.includes(next.type)) {
      setInvalid("Only JPEG, PNG or WebP.");
      return;
    }
    if (next && next.size > MAX_BYTES) {
      setInvalid("Over the 10 MB limit the server enforces.");
      return;
    }

    if (previewRef.current) URL.revokeObjectURL(previewRef.current);
    previewRef.current = next ? URL.createObjectURL(next) : null;
    setFile(next);
    setPreview(previewRef.current);
  }

  function submit() {
    if (running) return;
    if (mode === "url") {
      const trimmed = imageUrl.trim();
      if (!trimmed) return;
      onRun({
        kind: "url",
        imageUrl: trimmed,
        preview: trimmed,
        title: trimmed,
      });
      return;
    }
    if (!file || !preview) return;
    onRun({ kind: "upload", file, preview, title: file.name });
  }

  const ready = mode === "url" ? imageUrl.trim().length > 0 : file !== null;

  return (
    <section className="rounded-xl border border-line bg-panel">
      <div className="flex flex-wrap items-center gap-3 border-b border-line px-4 py-3">
        <div className="mr-auto">
          <h2 className="text-sm font-semibold">Input</h2>
          <p className="text-xs text-faint">
            A merchant food photo, by URL or upload.
          </p>
        </div>
        <div className="flex rounded-lg border border-line p-0.5 text-xs">
          {(["url", "upload"] as const).map((value) => (
            <button
              key={value}
              type="button"
              onClick={() => setMode(value)}
              className={`rounded-md px-3 py-1 font-medium transition-colors ${
                mode === value
                  ? "bg-raised text-text"
                  : "text-faint hover:text-muted"
              }`}
            >
              {value === "url" ? "URL" : "Upload"}
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-start">
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          {mode === "url" ? (
            <input
              type="url"
              value={imageUrl}
              onChange={(event) => setImageUrl(event.target.value)}
              onKeyDown={(event) => event.key === "Enter" && submit()}
              placeholder="https://example.com/burger.jpg"
              className="w-full rounded-lg border border-line bg-ink px-3 py-2 text-sm outline-none placeholder:text-faint focus:border-brand/60"
            />
          ) : (
            <label
              onDragOver={(event) => {
                event.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(event) => {
                event.preventDefault();
                setDragging(false);
                selectFile(event.dataTransfer.files?.[0] ?? null);
              }}
              className={`flex cursor-pointer items-center justify-center rounded-lg border border-dashed px-3 py-6 text-center text-xs transition-colors ${
                dragging
                  ? "border-brand/60 bg-brand/[.06] text-text"
                  : "border-line text-faint hover:border-line hover:bg-raised"
              }`}
            >
              <input
                type="file"
                accept={ACCEPTED.join(",")}
                onChange={(event) =>
                  selectFile(event.target.files?.[0] ?? null)
                }
                className="sr-only"
              />
              {file ? (
                <span className="truncate text-muted">
                  {file.name} · {Math.round(file.size / 1024)} KB
                </span>
              ) : (
                <span>Drop an image, or click to choose. JPEG/PNG/WebP.</span>
              )}
            </label>
          )}

          {invalid && <p className="text-[11px] text-fail">{invalid}</p>}

          <button
            type="button"
            onClick={submit}
            disabled={running || !ready}
            className="relative overflow-hidden self-start rounded-lg bg-brand px-4 py-2 text-sm font-medium text-ink transition-opacity hover:opacity-90 disabled:opacity-40"
          >
            {running ? "Running pipeline…" : "Run pipeline"}
            {running && <span className="sweep absolute inset-0" />}
          </button>
        </div>

        {preview && mode === "upload" && (
          // Local blob preview — next/image would need remotePatterns config.
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={preview}
            alt="Selected food photo"
            className="h-28 w-40 shrink-0 rounded-lg border border-line object-cover"
          />
        )}
      </div>
    </section>
  );
}
