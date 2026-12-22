"use client";

import { m, useSpring, useTransform, useVelocity } from "motion/react";
import { useEffect, useState } from "react";
import { usePrefersReducedMotion } from "@/components/motion/use-prefers-reduced-motion";
import { Odometer } from "@/components/ui/Odometer";
import { DOLLAR_STEP, MAX_DOLLARS, formatDollars } from "@/lib/city-planning";

const TICK_DOLLARS = 1000;
const TICKS = Array.from({ length: MAX_DOLLARS / TICK_DOLLARS + 1 }, (_, index) => index);
const SLIDE = { stiffness: 520, damping: 34 } as const;
const LEAN = { stiffness: 260, damping: 14 } as const;
const MAX_LEAN_DEG = 16;
/** Track lengths per second that push the pad to its full lean. */
const FULL_LEAN_SPEED = 2.5;

/**
 * The budget as a paving slab pushed along a track: it leans into the movement and settles back.
 * A real range input does the work; the slab is drawn underneath it and hidden from assistive tech.
 */
export function BudgetSlider({
  dollars,
  onChange,
}: {
  readonly dollars: number;
  readonly onChange: (dollars: number) => void;
}) {
  const share = dollars / MAX_DOLLARS;
  const isInstant = usePrefersReducedMotion();
  const [isHeld, setIsHeld] = useState(false);
  const position = useSpring(share, SLIDE);
  useEffect(() => {
    if (isInstant) position.jump(share);
    else position.set(share);
  }, [position, share, isInstant]);
  const x = useTransform(position, (value) => `${Math.min(1, Math.max(0, value)) * 100}cqw`);
  const lean = useSpring(
    useTransform(
      useVelocity(position),
      [-FULL_LEAN_SPEED, 0, FULL_LEAN_SPEED],
      [MAX_LEAN_DEG, 0, -MAX_LEAN_DEG],
    ),
    LEAN,
  );
  return (
    <div className="af-panel p-5 sm:p-6">
      <label
        htmlFor="city-budget"
        className="flex flex-wrap items-end justify-between gap-x-6 gap-y-1 font-semibold text-ink"
      >
        <span className="text-lg">Repair budget</span>
        <output htmlFor="city-budget" className="font-display text-5xl leading-none font-bold">
          <Odometer text={formatDollars(dollars)} />
        </output>
      </label>
      <div className="relative mt-5 h-14">
        <div aria-hidden="true" className="@container absolute inset-x-5 top-4 h-6">
          <div className="absolute inset-0 -mx-5 overflow-hidden rounded-md border-2 border-ink bg-canvas">
            <m.div style={{ scaleX: position }} className="mx-5 h-full origin-left bg-marker" />
            {/* The slab hides the seam; this fills the track's rounded start. */}
            <div className="absolute inset-y-0 left-0 w-5 bg-marker" />
          </div>
          <m.div style={{ x }} className="absolute inset-y-0 left-0 w-0">
            <m.div
              style={{ rotate: isInstant ? 0 : lean }}
              animate={{ scale: isHeld ? 1.12 : 1 }}
              className="absolute -top-3 -left-5 grid size-12 origin-bottom grid-cols-3 place-items-center rounded-lg border-2 border-ink bg-marker p-1.5 shadow-[0_4px_0_0_var(--color-ink)]"
            >
              {Array.from({ length: 9 }, (_, index) => (
                <span key={index} className="size-1.5 rounded-full bg-ink" />
              ))}
            </m.div>
          </m.div>
        </div>
        <input
          id="city-budget"
          type="range"
          min={0}
          max={MAX_DOLLARS}
          step={DOLLAR_STEP}
          value={dollars}
          aria-valuetext={formatDollars(dollars)}
          aria-describedby="city-budget-note"
          onPointerDown={() => setIsHeld(true)}
          onPointerUp={() => setIsHeld(false)}
          onPointerCancel={() => setIsHeld(false)}
          // Transparent, not gone: it still takes every press, key and touch.
          className="af-range absolute inset-0 m-0 size-full cursor-grab rounded-lg opacity-0 active:cursor-grabbing forced-colors:opacity-100"
          onChange={(event) => onChange(Number(event.target.value))}
        />
        <span
          aria-hidden="true"
          className="af-range-focus pointer-events-none absolute -inset-1.5 rounded-xl"
        />
      </div>
      <div aria-hidden="true" className="mx-5 mt-4 flex justify-between">
        {TICKS.map((tick) => (
          <span key={tick} className="flex w-0 flex-col items-center gap-1 text-xs text-muted">
            <span className={`w-0.5 bg-control ${tick % 5 ? "h-1.5" : "h-3"}`} />
            {tick % 5 ? null : <span>{formatDollars(tick * TICK_DOLLARS)}</span>}
          </span>
        ))}
      </div>
      <p id="city-budget-note" className="mt-3 text-sm text-muted">
        Costs are modeled from typical US city prices per repair, not local bids.
      </p>
    </div>
  );
}
