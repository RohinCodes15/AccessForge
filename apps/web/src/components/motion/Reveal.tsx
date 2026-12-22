"use client";

import { useInView } from "motion/react";
import { useRef, type CSSProperties, type ReactNode } from "react";

/**
 * Comes up once when it scrolls into view (af-reveal in src/styles/motion.css). `index` staggers
 * neighbours. Without JavaScript the noscript style in app/layout.tsx shows it at once.
 */
export function Reveal({
  children,
  index = 0,
  className = "",
}: {
  readonly children: ReactNode;
  readonly index?: number;
  readonly className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const isShown = useInView(ref, { once: true, margin: "0px 0px -12% 0px" });
  return (
    <div
      ref={ref}
      data-reveal=""
      data-shown={isShown ? "" : undefined}
      className={`af-reveal ${className}`}
      style={{ "--i": index } as CSSProperties}
    >
      {children}
    </div>
  );
}
