"use client";

import { useEffect, useId, useState, type ReactNode } from "react";

/**
 * Text that springs up next to a control on hover or keyboard focus. It stays while the pointer is
 * on it and goes away on Escape (WCAG 1.4.13). `children` gets the id for aria-describedby; leave
 * it unused when the text only repeats the control's name.
 */
export function Tooltip({
  text,
  side = "top",
  children,
}: {
  readonly text: ReactNode;
  readonly side?: "top" | "bottom" | "left";
  readonly children: (describedBy: string) => ReactNode;
}) {
  const id = useId();
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const dismiss = (event: KeyboardEvent) => {
      if (event.key === "Escape") setIsOpen(false);
    };
    document.addEventListener("keydown", dismiss);
    return () => document.removeEventListener("keydown", dismiss);
  }, [isOpen]);

  return (
    <span
      className="relative inline-flex"
      onPointerEnter={(event) => setIsOpen(event.pointerType === "mouse")}
      onPointerLeave={() => setIsOpen(false)}
      onFocus={(event) => setIsOpen(event.target.matches(":focus-visible"))}
      onBlur={() => setIsOpen(false)}
    >
      {children(id)}
      <span
        role="tooltip"
        id={id}
        data-open={isOpen ? "" : undefined}
        className={`af-tooltip ${SIDE_CLASSES[side]}`}
      >
        {text}
      </span>
    </span>
  );
}

const SIDE_CLASSES = {
  top: "bottom-full left-1/2 mb-2 -translate-x-1/2",
  bottom: "top-full left-1/2 mt-2 -translate-x-1/2",
  left: "right-full top-1/2 mr-2 -translate-y-1/2",
} as const;
