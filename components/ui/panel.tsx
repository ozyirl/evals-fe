import type { ComponentProps, ReactNode } from "react";

import { cn } from "@/lib/utils";

/**
 * Boxy building blocks: rectangular panels with 1px borders, a 36px header
 * with the title on the left and a mono index tag (`03 · LOOP`) on the right,
 * square status pips and corner-bracket frames. Adapted from the boxy-ui skill
 * to this app's theme tokens.
 */

export function formatIndex(index: number) {
  return String(index).padStart(2, "0");
}

export function Panel({ className, ...props }: ComponentProps<"section">) {
  return (
    <section
      className={cn(
        "flex min-w-0 flex-col rounded-[5px] border border-line bg-panel",
        className,
      )}
      {...props}
    />
  );
}

/** Mono index tag, e.g. `03 · LOOP`. */
export function IndexTag({
  index,
  label,
  className,
}: {
  index?: number;
  label: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "shrink-0 font-mono text-[10px] uppercase tracking-[0.14em] text-faint",
        className,
      )}
    >
      {index != null && (
        <>
          <span className="text-muted">{formatIndex(index)}</span>
          <span aria-hidden className="px-1">
            ·
          </span>
        </>
      )}
      {label}
    </span>
  );
}

export function PanelHeader({
  title,
  index,
  label,
  aside,
  className,
}: {
  title: ReactNode;
  index?: number;
  label?: ReactNode;
  /** Controls or status shown before the index tag. */
  aside?: ReactNode;
  className?: string;
}) {
  return (
    <header
      className={cn(
        "flex h-9 shrink-0 items-center justify-between gap-3 border-b border-line-soft px-3",
        className,
      )}
    >
      <h2 className="min-w-0 truncate text-[12.5px] font-medium tracking-tight text-text">
        {title}
      </h2>
      <div className="flex min-w-0 items-center gap-3">
        {aside}
        {label != null && <IndexTag index={index} label={label} />}
      </div>
    </header>
  );
}

/** Thin corner brackets drawn over a frame's edges. */
export function CornerFrame({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  const corner = "pointer-events-none absolute h-2.5 w-2.5 border-muted/60";
  return (
    <div className={cn("relative", className)}>
      {children}
      <span aria-hidden className={cn(corner, "left-0 top-0 border-l border-t")} />
      <span aria-hidden className={cn(corner, "right-0 top-0 border-r border-t")} />
      <span aria-hidden className={cn(corner, "bottom-0 left-0 border-b border-l")} />
      <span aria-hidden className={cn(corner, "bottom-0 right-0 border-b border-r")} />
    </div>
  );
}

/** Square status pip: the app's one repeated status mark. */
export function Pip({ className }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={cn("inline-block size-1.5 shrink-0 rounded-[1px]", className)}
    />
  );
}

/** Segmented control for a handful of options. */
export function Segmented<T extends string>({
  value,
  options,
  onChange,
  label,
  disabled = false,
}: {
  value: T | null;
  options: readonly { value: T; label: ReactNode; title?: string }[];
  onChange: (value: T) => void;
  /** Accessible name for the group. */
  label: string;
  disabled?: boolean;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className="flex shrink-0 rounded-[4px] border border-line p-0.5"
    >
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={active}
            title={option.title}
            disabled={disabled}
            onClick={() => onChange(option.value)}
            className={cn(
              "rounded-[3px] px-2 py-0.5 text-[11px] font-medium transition-colors disabled:opacity-50",
              active
                ? "bg-brand/15 text-brand ring-1 ring-inset ring-brand/50"
                : "text-faint hover:bg-raised hover:text-text",
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

/** Small bordered button. */
export const boxButtonClass =
  "inline-flex items-center gap-1.5 rounded-[4px] border border-line bg-raised px-2.5 py-1 text-[11.5px] text-muted transition-colors hover:border-faint hover:text-text active:bg-line-soft disabled:opacity-40";

/** The one filled button per screen, in the accent. */
export const primaryButtonClass =
  "inline-flex items-center justify-center gap-2 rounded-[4px] bg-brand px-3 py-2 text-[13px] font-medium text-ink transition-[filter] hover:brightness-110 active:brightness-95 disabled:opacity-40 disabled:hover:brightness-100";
