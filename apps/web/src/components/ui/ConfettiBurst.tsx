"use client";

import { Confetti } from "@/components/home/Confetti";
import { usePrefersReducedMotion } from "@/components/motion/use-prefers-reduced-motion";

/** One quick burst from the middle of the nearest positioned parent. Give it a new key to repeat. */
export function ConfettiBurst({ className = "size-80" }: { readonly className?: string }) {
  if (usePrefersReducedMotion()) return null;
  return (
    <svg
      aria-hidden="true"
      data-confetti=""
      viewBox="-100 -100 200 200"
      className={`pointer-events-none absolute top-1/2 left-1/2 z-10 max-w-none -translate-1/2 ${className}`}
    >
      <Confetti x={0} y={0} />
    </svg>
  );
}
