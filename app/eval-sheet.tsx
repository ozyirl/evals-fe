"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { boxButtonClass, IndexTag } from "@/components/ui/panel";

/**
 * Right-hand sheet on a native <dialog>: Escape, focus containment and the
 * backdrop come from the browser. Open state lives in the parent, so closing
 * and reopening keeps whatever the console already loaded.
 */
export function Sheet({
  open,
  onClose,
  title,
  index,
  label,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  index?: number;
  label: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-labelledby="sheet-title"
      onClose={onClose}
      // A click on the backdrop lands on the dialog element itself.
      onClick={(event) => event.target === event.currentTarget && onClose()}
      className="sheet fixed inset-y-0 right-0 left-auto m-0 h-dvh max-h-none w-full max-w-[560px] border-l border-line bg-panel p-0 text-text"
    >
      <div className="flex h-full flex-col">
        <header className="flex h-11 shrink-0 items-center gap-3 border-b border-line-soft px-4">
          <h2 id="sheet-title" className="text-[13px] font-medium">
            {title}
          </h2>
          <IndexTag index={index} label={label} />
          <button type="button" onClick={onClose} className={`${boxButtonClass} ml-auto`}>
            Close
            <span className="font-mono text-[10px] text-faint">esc</span>
          </button>
        </header>
        <div className="thin-scroll min-h-0 flex-1 overflow-y-auto">{children}</div>
      </div>
    </dialog>
  );
}
