"use client";

import { useRef, type PointerEvent } from "react";

/** Share of the sheet's height, or speed in px per ms, that lets go of it. */
const CLOSE_SHARE = 0.32;
const CLOSE_SPEED = 0.6;
const SETTLE_MS = 420;
const LEAVE_MS = 200;
// The spring of --ease-spring (styles/tokens.css), as Web Animations need the value itself.
const SPRING = "cubic-bezier(0.3, 1.5, 0.5, 1)";

type Drag = { readonly sheet: HTMLElement; readonly startY: number; readonly startAt: number };

/**
 * The grip at the top of a bottom sheet. Dragging it down pulls the sheet away; letting go early
 * springs it back. For pointers only: the sheet's own close button and Escape do the same.
 */
export function SheetHandle({
  sheetSelector,
  onDismiss,
  className = "",
}: {
  /** Finds the sheet this grip belongs to among its ancestors. */
  readonly sheetSelector: string;
  readonly onDismiss: () => void;
  readonly className?: string;
}) {
  const drag = useRef<Drag | null>(null);

  function offset(event: PointerEvent, { startY }: Drag): number {
    return Math.max(0, event.clientY - startY);
  }

  function start(event: PointerEvent<HTMLDivElement>) {
    const sheet = event.currentTarget.closest<HTMLElement>(sheetSelector);
    if (!sheet) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    // The entrance animation would otherwise keep hold of the transform.
    sheet.getAnimations().forEach((animation) => animation.finish());
    sheet.style.animation = "none";
    drag.current = { sheet, startY: event.clientY, startAt: event.timeStamp };
  }

  function move(event: PointerEvent) {
    if (!drag.current) return;
    drag.current.sheet.style.transform = `translateY(${offset(event, drag.current)}px)`;
  }

  function end(event: PointerEvent) {
    const current = drag.current;
    drag.current = null;
    if (!current) return;
    const { sheet, startAt } = current;
    const pulled = offset(event, current);
    const speed = pulled / Math.max(event.timeStamp - startAt, 1);
    const isLetGo = pulled > sheet.offsetHeight * CLOSE_SHARE || speed > CLOSE_SPEED;
    const from = { transform: `translateY(${pulled}px)` };
    sheet.style.transform = "";
    if (!isLetGo) {
      sheet.animate([from, { transform: "none" }], { duration: SETTLE_MS, easing: SPRING });
      return;
    }
    const leaving = sheet.animate([from, { transform: "translateY(105%)" }], {
      duration: LEAVE_MS,
      easing: "ease-in",
    });
    leaving.onfinish = () => {
      sheet.style.animation = "";
      onDismiss();
    };
  }

  return (
    <div
      aria-hidden="true"
      onPointerDown={start}
      onPointerMove={move}
      onPointerUp={end}
      onPointerCancel={end}
      className={`flex h-7 cursor-grab touch-none items-center justify-center active:cursor-grabbing ${className}`}
    >
      <span className="h-1.5 w-12 rounded-full bg-control" />
    </div>
  );
}
