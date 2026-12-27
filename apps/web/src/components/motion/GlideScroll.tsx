"use client";

import { useEffect } from "react";
import { usePrefersReducedMotion } from "./use-prefers-reduced-motion";

/**
 * A wheel or trackpad glides down the page this stands on, and goes through its stories part by
 * part. Keys, links and the scroll bar work as everywhere else, and so do fingers, which scroll
 * smoothly by themselves. Nothing glides for people who ask for less motion.
 */
export function GlideScroll() {
  const isStill = usePrefersReducedMotion();
  useEffect(() => {
    if (isStill || !window.matchMedia?.("(pointer: fine)").matches) return;
    let isCancelled = false;
    let stop = () => {};
    import("./glide")
      .then(({ startGlide }) => {
        if (!isCancelled) stop = startGlide();
      })
      // Without it the page scrolls the ordinary way.
      .catch((error: unknown) => console.error("The smooth scrolling could not be loaded", error));
    return () => {
      isCancelled = true;
      stop();
    };
  }, [isStill]);
  return null;
}
