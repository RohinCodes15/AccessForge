"use client";

import { m } from "motion/react";
import { useState, type KeyboardEvent } from "react";
import { MOTION_EASE_ENTER } from "@/components/motion/motion-tokens";
import { usePrefersReducedMotion } from "@/components/motion/use-prefers-reduced-motion";
import { STATE_DISPLAY, type VerificationState } from "@/lib/barriers";
import {
  clampStageIndex,
  LIFECYCLE_STEPS,
  resolveStoredStageIndex,
  TOKEN_MOVE_DURATION_MS,
  TOKEN_MOVE_DURATION_S,
  tokenTrackPercent,
} from "./lifecycle-token";

/**
 * Verification strip with a 3D token that moves to the record's stored stage in 400 ms,
 * never beyond it, with every stage's text always visible. Supports keyboard, touch, and
 * prefers-reduced-motion.
 */
export function Lifecycle({ current }: { readonly current?: VerificationState | "unknown" }) {
  const prefersReducedMotion = usePrefersReducedMotion();
  const storedIndex = resolveStoredStageIndex(current);
  const [inspected, setInspected] = useState({ stored: storedIndex, index: storedIndex });
  // A new stored stage starts over from there.
  const inspectedIndex = inspected.stored === storedIndex ? inspected.index : storedIndex;
  const activeIndex = clampStageIndex(inspectedIndex, storedIndex);
  const reached = storedIndex >= 0 ? storedIndex : LIFECYCLE_STEPS.length - 1;
  const activeStep = activeIndex >= 0 ? LIFECYCLE_STEPS[activeIndex] : null;
  const durationMs = prefersReducedMotion ? 0 : TOKEN_MOVE_DURATION_MS;
  const tokenPercent = activeIndex >= 0 ? tokenTrackPercent(activeIndex) : 0;

  function moveToStage(candidate: number) {
    if (storedIndex < 0) return;
    setInspected({ stored: storedIndex, index: clampStageIndex(candidate, storedIndex) });
  }

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (storedIndex < 0) return;
    if (event.key === "ArrowRight" || event.key === "ArrowDown") {
      event.preventDefault();
      moveToStage(activeIndex + 1);
    } else if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
      event.preventDefault();
      moveToStage(activeIndex - 1);
    } else if (event.key === "Home") {
      event.preventDefault();
      moveToStage(0);
    } else if (event.key === "End") {
      event.preventDefault();
      moveToStage(storedIndex);
    }
  }

  return (
    <div
      role="group"
      tabIndex={storedIndex >= 0 ? 0 : undefined}
      aria-label={
        current
          ? `Verification progress. Stored stage: ${STATE_DISPLAY[current].label}. Use arrow keys to inspect stages up to the stored stage.`
          : "Verification stages in order"
      }
      onKeyDown={handleKeyDown}
      className="relative rounded-lg focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-lamp"
      style={{ perspective: "520px" }}
    >
      {activeStep ? (
        <div aria-hidden="true" className="relative mb-3 hidden h-10 w-full touch-pan-y sm:block">
          <div className="absolute inset-x-[10%] top-1/2 h-1 -translate-y-1/2 rounded-full bg-line" />
          <m.div
            data-testid="verification-token"
            data-stage-index={String(activeIndex)}
            data-stored-stage={current}
            data-duration-ms={String(durationMs)}
            initial={
              prefersReducedMotion
                ? { left: `${tokenPercent}%`, rotateY: 0 }
                : { left: `${tokenTrackPercent(0)}%`, rotateY: -22 }
            }
            animate={{ left: `${tokenPercent}%`, rotateY: 0 }}
            transition={{
              duration: prefersReducedMotion ? 0 : TOKEN_MOVE_DURATION_S,
              ease: MOTION_EASE_ENTER,
            }}
            style={{
              transformStyle: "preserve-3d",
              transformOrigin: "center center",
            }}
            className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2"
          >
            <span
              className="flex size-9 items-center justify-center rounded-full border-2 border-white/80 bg-lamp font-display text-small font-extrabold text-on-lamp shadow-[0_6px_14px_rgb(15_23_42/0.35),0_2px_0_rgb(180_115_12)]"
              style={{ transform: "rotateX(16deg) translateZ(6px)" }}
            >
              {STATE_DISPLAY[activeStep].symbol}
            </span>
          </m.div>
        </div>
      ) : null}

      <ol className="isolate flex flex-col gap-0 sm:flex-row">
        {LIFECYCLE_STEPS.map((step, index) => {
          const { label, symbol } = STATE_DISPLAY[step];
          const isLit = storedIndex >= 0 ? index <= reached : true;
          const isStored = step === current;
          const isLocked = storedIndex >= 0 && index > storedIndex;
          return (
            <li
              key={step}
              aria-current={isStored ? "step" : undefined}
              data-stage={step}
              data-reached={isLit ? "true" : "false"}
              className="relative flex flex-1 items-center gap-3 pb-6 last:pb-0 sm:flex-col sm:gap-2.5 sm:pb-0 sm:text-center"
            >
              {index > 0 ? (
                // The stretch of street from the step before.
                <span
                  aria-hidden="true"
                  className={`absolute -z-10 bottom-[calc(100%-0.375rem)] left-[1.1875rem] h-6 w-0.5 sm:top-[1.1875rem] sm:right-1/2 sm:bottom-auto sm:left-[-50%] sm:h-0.5 sm:w-full ${
                    isLit ? "bg-lamp" : "bg-line"
                  }`}
                />
              ) : null}
              <button
                type="button"
                disabled={storedIndex < 0 || isLocked}
                onClick={() => moveToStage(index)}
                aria-label={`${label}${isStored ? " (stored stage)" : isLocked ? " (not reached)" : ""}`}
                className={`relative flex size-10 shrink-0 items-center justify-center rounded-full font-display text-small font-extrabold transition-transform ${
                  isLit
                    ? "bg-lamp text-on-lamp shadow-[0_0_22px_rgb(255_185_59/0.45)]"
                    : "bg-raised text-muted ring-1 ring-control ring-inset"
                } ${isStored && !prefersReducedMotion ? "af-pulse" : ""} ${
                  index === activeIndex && storedIndex >= 0
                    ? "ring-2 ring-ink ring-offset-2 ring-offset-canvas"
                    : ""
                } disabled:cursor-default`}
              >
                <span aria-hidden="true">{symbol}</span>
              </button>
              <span className={`text-small font-semibold ${isLit ? "text-ink" : "text-muted"}`}>
                {label}
              </span>
            </li>
          );
        })}
      </ol>

      {current === "rejected" ? (
        <p className="mt-3 text-caption font-semibold text-muted" data-testid="rejected-stage-note">
          Stored status: Rejected. Token stays at the first step and does not advance.
        </p>
      ) : null}
    </div>
  );
}
