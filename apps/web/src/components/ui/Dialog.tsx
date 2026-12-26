"use client";

import { X } from "lucide-react";
import { useEffect, useId, useRef, type ReactNode } from "react";
import { usePageFlag } from "@/lib/page-flag";

/**
 * A modal that springs in. It is a native <dialog>: focus stays inside, Escape closes it, and
 * focus goes back to where it was. A click on the backdrop closes it too.
 */
export function Dialog({
  title,
  isTitleHidden = false,
  isOpen,
  onClose,
  className = "w-[min(38rem,calc(100%-2rem))]",
  children,
}: {
  readonly title: string;
  /** Names the dialog for screen readers only, and leaves out the header with its close button. */
  readonly isTitleHidden?: boolean;
  readonly isOpen: boolean;
  readonly onClose: () => void;
  readonly className?: string;
  readonly children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  usePageFlag("dialog", isOpen);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog || dialog.open === isOpen) return;
    // shortcut: very old browsers and jsdom lack showModal; there a plain open dialog still works.
    if (isOpen) {
      if (typeof dialog.showModal === "function") dialog.showModal();
      else dialog.setAttribute("open", "");
    } else if (typeof dialog.close === "function") dialog.close();
    else dialog.removeAttribute("open");
  }, [isOpen]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={onClose}
      onClick={(event) => {
        // The backdrop belongs to the dialog element itself; everything else is inside it.
        if (event.target === event.currentTarget) onClose();
      }}
      className={`af-dialog m-auto max-h-[min(44rem,85dvh)] overflow-hidden rounded-panel border border-ink/12 bg-surface p-0 text-ink shadow-lift ${className}`}
    >
      <div className="flex max-h-[min(44rem,85dvh)] flex-col">
        <div
          className={
            isTitleHidden ? "sr-only" : "flex items-center justify-between gap-4 px-6 pt-5 pb-3"
          }
        >
          <h2 id={titleId} className="af-h3">
            {title}
          </h2>
          {isTitleHidden ? null : (
            <button type="button" aria-label="Close" onClick={onClose} className="af-icon-button">
              <X aria-hidden="true" className="size-5" />
            </button>
          )}
        </div>
        <div className="af-more min-h-0 overflow-y-auto">{children}</div>
      </div>
    </dialog>
  );
}
