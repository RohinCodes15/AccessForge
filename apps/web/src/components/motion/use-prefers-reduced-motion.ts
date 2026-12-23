"use client";

import { useMediaQuery } from "@/lib/use-media-query";

// MotionConfig reducedMotion="user" only drops transform and layout animation. Anything else
// (pathLength drawing, opacity sequences) must check this and jump to its final state.
// False while the server's page is being taken over, so both say the same words.
export function usePrefersReducedMotion(): boolean {
  return useMediaQuery("(prefers-reduced-motion: reduce)");
}
