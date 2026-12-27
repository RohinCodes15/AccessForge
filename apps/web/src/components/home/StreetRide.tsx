"use client";

import {
  animate,
  m,
  useInView,
  useMotionValue,
  useMotionValueEvent,
  useTransform,
  type MotionValue,
} from "motion/react";
import { useEffect, useId, useState, type ReactNode, type RefObject } from "react";
import { usePrefersReducedMotion } from "@/components/motion/use-prefers-reduced-motion";
import { SceneCanvas } from "@/components/scene/SceneCanvas";
import { useScene } from "@/components/scene/use-scene";
import { ConfettiBurst } from "@/components/ui/ConfettiBurst";
import { PageIcon, PlaceIcon } from "@/components/ui/Icon";
import { Corner, Rider, Truck } from "./StreetCast";
import { StreetScenery } from "./StreetScenery";
import { CLINIC_X, HOME_X, pan, RIDE_ENDS, STREETS, WORLD } from "./street-ride";

const SPEED_PER_S = 200;
/** The first stretch is short, so it takes this long to be noticed. */
const MIN_RIDE_S = 2.4;
/** Shows the sidewalk, not only the sky above the rider. */
const SEEN_SHARE = 0.85;
/** The crew cuts a new ramp before the rider sets off again. */
const REPAIR_S = 1.1;
const BUMP_S = 0.55;
/** The skyline slides less than the street, so it reads as far away. */
const SKYLINE_SHARE = 0.22;

type Ride = "rolling" | "blocked" | "arrived";

const buildRide = async (
  canvas: HTMLCanvasElement,
  { isStill, onSettled }: { readonly isStill: boolean; readonly onSettled: () => void },
) => {
  const { createSideScene } = await import("@/components/scene/side-scene");
  return createSideScene(canvas, { kind: "ride", isStill, onSettled });
};

/**
 * One trip along a street, from the side, in 3D where the browser can draw it. The flat drawing
 * underneath stands in elsewhere, and always carries the text alternative. The rider rolls from home, bumps to a stop at the first
 * corner without a ramp, and reaches the clinic only when both are repaired.
 */
export function StreetRide({
  fixed,
  summary,
  skyline,
}: {
  /** Corners repaired, in route order. */
  readonly fixed: number;
  /** Text alternative, also announced when it changes. */
  readonly summary: string;
  /** A server-drawn skyline for behind the street. */
  readonly skyline?: ReactNode;
}) {
  const summaryId = useId();
  const { boxRef, canvasRef, canvasKey, sceneRef, state, isFlat } = useScene({
    build: buildRide,
    onReady: (scene) => {
      scene.setFixed(fixed);
      scene.setRide(x.get(), bump.get());
    },
  });
  const { x, bump, ride } = useRide(boxRef, fixed);
  const place = () => sceneRef.current?.setRide(x.get(), bump.get());
  useMotionValueEvent(x, "change", place);
  useMotionValueEvent(bump, "change", place);
  useEffect(() => sceneRef.current?.setFixed(fixed), [sceneRef, fixed]);
  const slide = useCamera(boxRef, x);
  const far = useTransform(slide, (value) => value * SKYLINE_SHARE);
  return (
    <figure>
      <div
        ref={boxRef}
        className="af-night relative h-[clamp(13rem,100svh-25rem,21rem)] overflow-hidden rounded-panel border border-line bg-linear-to-b from-well via-canvas via-45% to-raised sm:h-[clamp(13rem,100svh-23rem,32rem)]"
      >
        <m.div
          aria-hidden="true"
          data-stand-in=""
          style={{ x: far }}
          className={`absolute inset-0 transition-opacity duration-700 ${isFlat ? "" : "opacity-0"}`}
        >
          {skyline}
        </m.div>
        <m.svg
          role="img"
          data-stand-in=""
          aria-labelledby={summaryId}
          viewBox={`0 0 ${WORLD.width} ${WORLD.height}`}
          className={`absolute inset-y-0 left-0 h-full max-w-none overflow-visible transition-opacity duration-700 ${isFlat ? "" : "opacity-0"}`}
          style={{ x: slide }}
        >
          <StreetScenery x={x} />
          {STREETS.map(({ from }, index) => (
            <Corner
              key={from}
              at={from}
              isFixed={index < fixed}
              isHit={ride === "blocked" && index === fixed}
            />
          ))}
          {fixed > 0 ? <Truck key={fixed} corner={STREETS[fixed - 1]!.from} /> : null}
          <Rider x={x} bump={bump} fixed={fixed} />
        </m.svg>
        <SceneCanvas
          key={canvasKey}
          ref={canvasRef}
          sceneRef={sceneRef}
          state={state}
          onLean={(toX, toY) => sceneRef.current?.lean(toX, toY)}
          className="absolute inset-0 size-full"
        />
        {ride === "arrived" ? (
          <div className="absolute top-1/2 right-[28%] sm:right-[14%]">
            <ConfettiBurst className="size-[26rem]" />
          </div>
        ) : null}
      </div>
      <figcaption>
        <RideTrack x={x} fixed={fixed} ride={ride} />
        <div className="mt-4 flex flex-wrap items-baseline justify-between gap-x-8 gap-y-1">
          <p id={summaryId} aria-live="polite" className="font-semibold text-ink">
            {summary}
          </p>
          <p className="text-small text-muted">Illustration, not a map or a real result.</p>
        </div>
      </figcaption>
    </figure>
  );
}

/** Rolls the rider to where this repair choice lets the trip go, once the street is on screen. */
function useRide(viewRef: RefObject<HTMLDivElement | null>, fixed: number) {
  const isInstant = usePrefersReducedMotion();
  const isInView = useInView(viewRef, { amount: SEEN_SHARE });
  const isOnScreen = useInView(viewRef);
  const x = useMotionValue<number>(HOME_X);
  const bump = useMotionValue(0);
  const [ended, setEnded] = useState<number | null>(null);
  const goal = RIDE_ENDS[fixed] ?? CLINIC_X;

  useEffect(() => {
    if (isInstant) {
      x.set(goal);
      return;
    }
    if (!isInView) {
      // Coming back to the street plays the trip again.
      if (!isOnScreen) x.set(HOME_X);
      return;
    }
    // A trip that now ends sooner starts again from home.
    if (x.get() > goal) x.set(HOME_X);
    const distance = goal - x.get();
    let isCancelled = false;
    const roll = animate(x, goal, {
      delay: x.get() === HOME_X ? 0.2 : REPAIR_S,
      duration: distance === 0 ? 0 : Math.max(MIN_RIDE_S, distance / SPEED_PER_S),
      ease: [0.45, 0.05, 0.4, 1],
    });
    bump.set(0);
    roll.then(() => {
      if (isCancelled) return;
      setEnded(fixed);
      if (goal !== CLINIC_X)
        animate(bump, [0, 1, -0.35, 0.5, 0], { duration: BUMP_S, ease: "easeOut" });
    });
    return () => {
      isCancelled = true;
      roll.stop();
      setEnded(null);
    };
  }, [isInstant, isInView, isOnScreen, fixed, goal, x, bump]);

  const hasEnded = isInstant || ended === fixed;
  const ride: Ride = !hasEnded ? "rolling" : goal === CLINIC_X ? "arrived" : "blocked";
  return { x, bump, ride };
}

/** Slides the street so the rider stays in view, whatever the width of the screen. */
function useCamera(viewRef: RefObject<HTMLDivElement | null>, x: MotionValue<number>) {
  const width = useMotionValue(0);
  const height = useMotionValue(0);
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    const observer = new ResizeObserver(() => {
      width.set(view.clientWidth);
      height.set(view.clientHeight);
    });
    observer.observe(view);
    return () => observer.disconnect();
  }, [viewRef, width, height]);
  return useTransform(() => {
    const scale = height.get() / WORLD.height;
    return -pan(x.get() * scale, width.get(), WORLD.width * scale);
  });
}

/** The whole trip at a glance, because a phone shows only part of the street at once. */
function RideTrack({
  x,
  fixed,
  ride,
}: {
  readonly x: MotionValue<number>;
  readonly fixed: number;
  readonly ride: Ride;
}) {
  const share = (at: number) => (at - HOME_X) / (CLINIC_X - HOME_X);
  const drawn = useTransform(x, (value) => share(value));
  const isOpen = fixed === STREETS.length;
  return (
    <div aria-hidden="true" className="mt-5 flex items-center gap-3">
      <PageIcon href="/" />
      <div className="relative h-2.5 flex-1 rounded-full bg-raised">
        <div className="absolute inset-0 overflow-hidden rounded-full">
          <m.div
            style={{ scaleX: drawn }}
            className={`h-full origin-left rounded-full ${isOpen ? "bg-route" : "bg-error"}`}
          />
        </div>
        {STREETS.map(({ from }, index) => (
          <span
            key={from}
            style={{ left: `${share(from) * 100}%` }}
            className={`absolute top-1/2 grid size-6 -translate-1/2 place-items-center rounded-full border-2 bg-canvas ${
              index < fixed ? "border-route text-route" : "border-error text-error"
            } ${ride === "blocked" && index === fixed ? "af-shake" : ""}`}
          >
            <svg viewBox="0 0 12 12" className="size-3 fill-none stroke-current" strokeWidth={2.4}>
              <path d={index < fixed ? "M2 6.5L5 9.5L10 3" : "M3 3L9 9M9 3L3 9"} />
            </svg>
          </span>
        ))}
      </div>
      <PlaceIcon type="health" className="size-7" />
    </div>
  );
}
