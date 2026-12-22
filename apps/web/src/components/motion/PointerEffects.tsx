"use client";

import { useEffect } from "react";
import { usePrefersReducedMotion } from "./use-prefers-reduced-motion";

const LIT = ".af-lift, .af-tilt, .af-row";
const LEANING = ".af-tilt";
const MAGNETIC = ".af-button-primary";
const EFFECT_PROPERTIES = [
  "--light-x",
  "--light-y",
  "--tilt-x",
  "--tilt-y",
  "--pull-x",
  "--pull-y",
] as const;
const MAX_TILT_DEG = 7;
/** How far a primary button follows the pointer, as a share of the pointer's offset, and at most. */
const PULL_SHARE = 0.22;
const MAX_PULL_PX = 10;
const HALF = 0.5;

function setAll(element: HTMLElement, values: Readonly<Record<string, string>>) {
  for (const [name, value] of Object.entries(values)) element.style.setProperty(name, value);
}

/** Where the pointer is along an edge, from 0 to 1. A scroll can leave it outside the element. */
const along = (at: number, start: number, size: number) =>
  Math.min(1, Math.max(0, (at - start) / (size || 1)));

function pull(share: number, size: number): string {
  const offset = (share - HALF) * size * PULL_SHARE;
  return `${Math.min(MAX_PULL_PX, Math.max(-MAX_PULL_PX, offset))}px`;
}

/** Aims every effect that applies to the elements under the pointer; returns those elements. */
function aimEffects(target: Element, x: number, y: number): readonly HTMLElement[] {
  const card = target.closest<HTMLElement>(LIT);
  const button = target.closest<HTMLElement>(MAGNETIC);
  if (card) {
    const box = card.getBoundingClientRect();
    const across = along(x, box.left, box.width);
    const down = along(y, box.top, box.height);
    setAll(card, { "--light-x": `${across * 100}%`, "--light-y": `${down * 100}%` });
    if (card.matches(LEANING)) {
      setAll(card, {
        "--tilt-x": `${(HALF - down) * 2 * MAX_TILT_DEG}deg`,
        "--tilt-y": `${(across - HALF) * 2 * MAX_TILT_DEG}deg`,
      });
    }
  }
  if (button) {
    const box = button.getBoundingClientRect();
    setAll(button, {
      "--pull-x": pull(along(x, box.left, box.width), box.width),
      "--pull-y": pull(along(y, box.top, box.height), box.height),
    });
  }
  return [card, button].filter((element) => element !== null);
}

/**
 * One listener answers the mouse for the whole site: cards light up under the pointer and lean
 * toward it, and primary buttons are pulled to it. CSS (src/styles/components.css) draws the
 * effect from the properties set here. Off for touch and under reduced motion.
 */
export function PointerEffects() {
  const reduceMotion = usePrefersReducedMotion();
  useEffect(() => {
    if (reduceMotion) return;
    let frame = 0;
    let aimed: readonly HTMLElement[] = [];
    function follow(event: PointerEvent) {
      if (event.pointerType !== "mouse" || frame) return;
      const { target, clientX, clientY } = event;
      frame = requestAnimationFrame(() => {
        frame = 0;
        const next = target instanceof Element ? aimEffects(target, clientX, clientY) : [];
        for (const element of aimed) {
          if (next.includes(element)) continue;
          // The light stays where it was while it fades; the lean and the pull spring back.
          for (const name of EFFECT_PROPERTIES.slice(2)) element.style.removeProperty(name);
        }
        aimed = next;
      });
    }
    document.addEventListener("pointermove", follow, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("pointermove", follow);
    };
  }, [reduceMotion]);
  return null;
}
