"use client";

import { useEffect, useRef, useState } from "react";
import {
  Panel,
  PanelHeader,
  Pip,
  primaryButtonClass,
  Segmented,
} from "@/components/ui/panel";
import type { Decider } from "@/lib/api";
import { DECIDER_LABEL } from "@/lib/qa";
import { cn } from "@/lib/utils";

/** Mirrors MAX_IMAGE_BYTES and SUPPORTED_IMAGE_TYPES on the server. */
const MAX_BYTES = 10 * 1024 * 1024;
const ACCEPTED = ["image/jpeg", "image/png", "image/webp"];

export type RunInput =
  | { kind: "url"; imageUrl: string; preview: string; title: string }
  | { kind: "upload"; file: File; preview: string; title: string };

type Mode = "url" | "upload";

const MODES = [
  { value: "url", label: "URL" },
  { value: "upload", label: "Upload" },
] as const;

export function SourcePanel({
  running,
  onRun,
  index,
  decider,
  deciders,
  onDecider,
}: {
  running: boolean;
  onRun: (input: RunInput) => void;
  index?: number;
  decider: Decider;
  /** What the server can run; Jev is missing without a TypeSafe key there. */
  deciders: Decider[];
  onDecider: (decider: Decider) => void;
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
    <Panel className="shrink-0">
      <PanelHeader
        title="Input"
        index={index}
        label="Input"
        aside={
          <Segmented
            label="Image source"
            value={mode}
            options={MODES}
            onChange={setMode}
          />
        }
      />

      <div className="flex flex-col gap-2 p-3">
        {mode === "url" ? (
          <>
            <label
              htmlFor="image-url"
              className="font-mono text-[10px] uppercase tracking-[0.14em] text-faint"
            >
              Food photo URL
            </label>
            <input
              id="image-url"
              type="url"
              value={imageUrl}
              onChange={(event) => setImageUrl(event.target.value)}
              onKeyDown={(event) => event.key === "Enter" && submit()}
              placeholder="https://cdn.example.com/burger.jpg"
              className="h-9 w-full rounded-[4px] border border-line bg-ink px-2.5 text-[13px] placeholder:text-faint focus-visible:border-brand/70 focus-visible:outline-none"
            />
          </>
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
            className={cn(
              "flex items-center gap-3 rounded-[4px] border border-dashed p-2 text-[12px] transition-colors focus-within:border-brand/70",
              dragging
                ? "border-brand/70 bg-brand/[.06] text-text"
                : "border-line text-faint hover:border-faint hover:text-muted",
            )}
          >
            <input
              type="file"
              accept={ACCEPTED.join(",")}
              onChange={(event) => selectFile(event.target.files?.[0] ?? null)}
              className="sr-only"
            />
            {preview ? (
              // Local blob preview; next/image would need remotePatterns config.
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={preview}
                alt="Selected food photo"
                width={56}
                height={42}
                className="h-[42px] w-14 shrink-0 rounded-[3px] border border-line object-cover"
              />
            ) : (
              <span
                aria-hidden
                className="grid h-[42px] w-14 shrink-0 place-items-center rounded-[3px] border border-line font-mono text-[9.5px] text-faint"
              >
                JPG
              </span>
            )}
            <span className="min-w-0">
              {file ? (
                <>
                  <span className="block truncate text-muted">{file.name}</span>
                  <span className="font-mono text-[10px]">
                    {Math.round(file.size / 1024)} KB · click to replace
                  </span>
                </>
              ) : (
                <>
                  <span className="block text-muted">Drop a photo or choose one</span>
                  <span className="font-mono text-[10px]">JPEG, PNG, WebP · 10 MB max</span>
                </>
              )}
            </span>
          </label>
        )}

        {invalid && (
          <p role="alert" className="text-[11px] text-fail">
            {invalid}
          </p>
        )}

        <div className="mt-1 flex items-center justify-between gap-2 border-t border-line-soft pt-2.5">
          <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-faint">
            Decider
          </span>
          <Segmented
            label="Decider for the gate and QA"
            value={decider}
            options={deciders.map((value) => ({
              value,
              label: DECIDER_LABEL[value],
            }))}
            onChange={onDecider}
            disabled={running}
          />
        </div>
        <p className="text-[11px] leading-4 text-faint">
          {decider === "jev"
            ? "Jev makes the gate and QA calls. Gemini still assesses, writes the notes and calls the same image in shadow, for the head-to-head."
            : deciders.includes("jev")
              ? "Gemini makes the gate and QA calls."
              : "Gemini makes the gate and QA calls. Jev needs TYPESAFE_API_KEY on the server."}
        </p>
      </div>

      <footer className="border-t border-line-soft p-3">
        <button
          type="button"
          onClick={submit}
          disabled={running || !ready}
          className={cn(primaryButtonClass, "w-full")}
        >
          {running && <Pip className="bg-ink node-running" />}
          {running ? "Running the loop" : "Run the loop"}
        </button>
      </footer>
    </Panel>
  );
}
