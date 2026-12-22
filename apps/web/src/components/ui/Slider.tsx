"use client";

import { m, useSpring, useTransform, useVelocity } from "motion/react";
import { useEffect, useState, type CSSProperties } from "react";
import { usePrefersReducedMotion } from "@/components/motion/use-prefers-reduced-motion";

const SLIDE = { stiffness: 520, damping: 34 } as const;
const LEAN = { stiffness: 260, damping: 14 } as const;
const MAX_LEAN_DEG = 16;
/** Track lengths per second that push the slab to its full lean. */
const FULL_LEAN_SPEED = 2.5;
const HELD_SCALE = 1.14;
const DOMES = Array.from({ length: 9 }, (_, index) => index);

/**
 * A dimmer for a street: a slab of tactile paving pushed along a dark road that lights up behind
 * it. Street lamps can stand at the values where something happens; each one strikes as the slab
 * passes. A real range input does the work, unseen on top; everything drawn is decoration.
 */
export function Slider({
  id,
  value,
  max,
  step,
  valueText,
  describedBy,
  lampsAt = [],
  onChange,
}: {
  /** The label's `htmlFor`. */
  readonly id: string;
  readonly value: number;
  readonly max: number;
  readonly step: number;
  readonly valueText: string;
  readonly describedBy?: string;
  readonly lampsAt?: readonly number[];
  readonly onChange: (value: number) => void;
}) {
  const share = max > 0 ? value / max : 0;
  const isInstant = usePrefersReducedMotion();
  const [isHeld, setIsHeld] = useState(false);
  const position = useSpring(share, SLIDE);
  useEffect(() => {
    if (isInstant) position.jump(share);
    else position.set(share);
  }, [position, share, isInstant]);
  const x = useTransform(position, (at) => `${Math.min(1, Math.max(0, at)) * 100}cqw`);
  const lean = useSpring(
    useTransform(
      useVelocity(position),
      [-FULL_LEAN_SPEED, 0, FULL_LEAN_SPEED],
      [MAX_LEAN_DEG, 0, -MAX_LEAN_DEG],
    ),
    LEAN,
  );
  return (
    <div className={`relative h-14 ${lampsAt.length ? "mt-10" : ""}`}>
      <input
        id={id}
        type="range"
        min={0}
        max={max}
        step={step}
        value={value}
        aria-valuetext={valueText}
        aria-describedby={describedBy}
        onPointerDown={() => setIsHeld(true)}
        onPointerUp={() => setIsHeld(false)}
        onPointerCancel={() => setIsHeld(false)}
        className="af-range peer"
        onChange={(event) => onChange(Number(event.target.value))}
      />
      {/* Inset by half the slab, so the slab's middle runs from one end of the road to the other. */}
      <div
        aria-hidden="true"
        className="group @container pointer-events-none absolute inset-x-6 top-4 h-6 peer-focus-visible:[&_[data-slab]]:outline-3 forced-colors:hidden"
      >
        <div className="absolute inset-0 -mx-6 overflow-hidden rounded-full bg-abyss shadow-[inset_0_2px_7px_rgb(0_0_0/0.7),0_0_0_1px_var(--color-line)]">
          <span className="absolute inset-x-4 top-1/2 h-0.5 -translate-y-1/2 bg-[repeating-linear-gradient(90deg,rgb(241_246_243/0.32)_0_10px,transparent_10px_24px)]" />
          {/* The slab hides the seam between these two. */}
          <span className="absolute inset-y-0 left-0 w-6 bg-lamp" />
          <m.span
            style={{ scaleX: position }}
            className="absolute inset-x-6 inset-y-0 origin-left bg-lamp"
          />
        </div>
        {lampsAt.map((at) => (
          <StreetLamp key={at} share={at / max} isLit={value >= at} />
        ))}
        <m.div style={{ x }} className="absolute inset-y-0 left-0 w-0">
          <m.div
            data-slab=""
            style={{ rotate: isInstant ? 0 : lean }}
            animate={{ scale: isHeld ? HELD_SCALE : 1 }}
            className="absolute -top-3 -left-6 grid size-12 origin-bottom grid-cols-3 place-items-center rounded-xl bg-linear-to-b from-lamp-hot to-lamp p-1.5 shadow-[0_0_34px_-2px_rgb(255_185_59/0.6),0_12px_20px_-8px_rgb(0_8_14/0.95),inset_0_1px_0_rgb(255_255_255/0.6)] outline-offset-4 outline-ink"
          >
            {DOMES.map((dome) => (
              <span
                key={dome}
                className="size-2.5 rounded-full bg-[radial-gradient(circle_at_40%_30%,#fff1cc,#e2971a_70%)] shadow-[0_1px_1px_rgb(90_50_0/0.6)]"
              />
            ))}
          </m.div>
        </m.div>
      </div>
    </div>
  );
}

function StreetLamp({ share, isLit }: { readonly share: number; readonly isLit: boolean }) {
  return (
    <span
      data-lit={isLit ? "" : undefined}
      style={{ "--at": share } as CSSProperties}
      className="group/lamp absolute bottom-full left-[calc(var(--at)*100%)] w-0"
    >
      <span className="absolute bottom-0 -left-px h-7 w-0.5 bg-control" />
      <span className="absolute bottom-6 -left-1.75 size-3.5 rounded-full border-2 border-control bg-abyss" />
      {/* The glow and the light on the road: drawn once, then only faded and scaled. */}
      <span className="absolute bottom-6 -left-1.75 size-3.5 scale-50 rounded-full bg-lamp-hot opacity-0 shadow-[0_0_18px_7px_rgb(255_185_59/0.6)] transition duration-300 ease-spring group-data-lit/lamp:scale-125 group-data-lit/lamp:opacity-100" />
      <span className="absolute -bottom-2 -left-6 h-4 w-12 scale-50 rounded-full bg-[radial-gradient(closest-side,rgb(255_225_160/0.95),transparent)] opacity-0 transition duration-300 group-data-lit/lamp:scale-100 group-data-lit/lamp:opacity-100" />
    </span>
  );
}
