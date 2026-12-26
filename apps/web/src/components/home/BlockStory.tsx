"use client";

import { m, useScroll, useTransform, type MotionValue } from "motion/react";
import { useRef } from "react";
import { usePrefersReducedMotion } from "@/components/motion/use-prefers-reduced-motion";
import {
  dollars,
  snap,
  STAGE_COUNT,
  stageProgress,
  STORY_BARRIERS,
  STORY_COST,
  STORY_PEOPLE,
} from "./block-story";
import { StreetStage } from "./StreetStage";

const STAGES = [
  {
    title: "Barriers pile up",
    text: "Two corners without curb ramps and one lifted slab. Each looks small on its own.",
  },
  {
    title: "The route stops",
    text: "Someone using a wheelchair sets off for the library and gets as far as the first corner. With no ramp, there is no way down to the crossing.",
  },
  {
    title: "The cost adds up",
    text: `Fixing all three comes to about ${dollars(STORY_COST)} at typical prices paid by US cities.`,
  },
  {
    title: "Repairs go in together",
    text: "Fixing only one would leave the trip blocked. All three stand on the same route, so they work as a group.",
  },
  {
    title: "The route opens",
    text: "Same street, same trip, now open from door to door.",
  },
  {
    title: `${STORY_PEOPLE} people reconnected`,
    text: "Every lit window is someone who can reach the library again. AccessForge looks for the groups of repairs that open the most trips for the money.",
  },
] as const;
/** One scroll plays the whole story, slowly enough to read each part of it: see the glide. */
const PLAYS_S = STAGES.length * 2.5;

/**
 * The problem, told by scrolling: a street corner stays in view while six short passages go by, and
 * the scroll position plays it forwards or back. The passages carry the whole story as text, so
 * the picture is decorative; it can also be turned and clicked, for the fun of it. Reduced motion shows each stage finished, with nothing in between.
 */
export function BlockStory() {
  const listRef = useRef<HTMLOListElement>(null);
  const isInstant = usePrefersReducedMotion();
  const { scrollYProgress } = useScroll({ target: listRef, offset: ["start 0.75", "end 0.75"] });
  const progress = useTransform(scrollYProgress, (value) =>
    isInstant ? Math.ceil(value * STAGE_COUNT) / STAGE_COUNT : value,
  );
  return (
    <section aria-labelledby="block-story-heading" className="relative bg-canvas">
      <div
        data-paced={PLAYS_S}
        className="af-page lg:grid lg:grid-cols-[minmax(0,5fr)_minmax(0,9fr)] lg:gap-8"
      >
        <h2
          id="block-story-heading"
          className="af-display pt-16 pb-8 text-title lg:col-start-1 lg:row-start-1 lg:pt-32 lg:pb-0"
        >
          Three small barriers can end a trip
        </h2>
        <div className="sticky top-0 z-10 -mx-5 bg-canvas pt-20 pb-3 after:absolute after:inset-x-0 after:top-full after:h-10 after:bg-linear-to-b after:from-canvas after:to-transparent sm:-mx-8 lg:after:hidden lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:-mr-8 lg:ml-0 min-[90rem]:-mr-24 lg:flex lg:h-dvh lg:flex-col lg:justify-center lg:pt-16 lg:pb-6">
          <div className="h-[34svh] lg:h-[66svh]">
            <StreetStage progress={progress} />
          </div>
          <div aria-hidden="true">
            <Readouts progress={progress} />
          </div>
        </div>
        <ol
          ref={listRef}
          // The street stays in view until the last part has played.
          className="mb-[25svh] lg:col-start-1 lg:row-start-2"
        >
          {STAGES.map((stage) => (
            <li
              key={stage.title}
              className="flex min-h-[58svh] flex-col justify-center lg:min-h-[78svh]"
            >
              <h3 className="af-h2">{stage.title}</h3>
              <p className="mt-4 max-w-md text-lead text-muted">{stage.text}</p>
            </li>
          ))}
        </ol>
      </div>
      <p className="af-page af-divider border-t py-6 text-small text-muted">
        An illustrated corner, not a real place, and a made-up number of people. Curb ramp price
        from the City of San Diego, slab repair price from the City of Sierra Madre.
      </p>
    </section>
  );
}

/** What the repairs cost and whom they reach, counting as the reader scrolls. */
function Readouts({ progress }: { readonly progress: MotionValue<number> }) {
  const amount = useTransform(progress, (value) => dollars(stageProgress(value, 2) * STORY_COST));
  const people = useTransform(progress, (value) =>
    String(Math.round(stageProgress(value, 5) * STORY_PEOPLE)),
  );
  const spring = useTransform(progress, (value) =>
    Math.max(0, snap(stageProgress(value, 5) * 2.4)),
  );
  return (
    <div className="mt-2 flex items-end justify-between gap-6 px-5 sm:px-8 lg:pr-8 lg:pl-0 min-[90rem]:pr-24">
      <div className="min-w-0 flex-1">
        <p className="af-display text-[clamp(1.75rem,1rem+3vw,3.25rem)] leading-none">
          <m.span>{amount}</m.span>
        </p>
        <div className="mt-3 flex h-3 gap-1">
          {STORY_BARRIERS.map(({ id, cost }, index) => (
            <div
              key={id}
              className="min-w-3 overflow-hidden rounded-full bg-raised"
              style={{ flexGrow: cost }}
            >
              <CostShare index={index} progress={progress} />
            </div>
          ))}
        </div>
      </div>
      <m.p
        style={{ scale: spring, originX: 1, originY: 1 }}
        className="flex shrink-0 flex-col items-end text-small font-semibold text-lamp-hot"
      >
        <m.span className="af-display text-[clamp(2.5rem,1.4rem+4vw,4.75rem)] leading-[0.9] text-lamp-hot">
          {people}
        </m.span>
        people reconnected
      </m.p>
    </div>
  );
}

function CostShare({
  index,
  progress,
}: {
  readonly index: number;
  readonly progress: MotionValue<number>;
}) {
  const before = STORY_BARRIERS.slice(0, index).reduce((sum, { cost }) => sum + cost, 0);
  const { cost } = STORY_BARRIERS[index]!;
  const scaleX = useTransform(progress, (value) =>
    Math.min(1, Math.max(0, (stageProgress(value, 2) * STORY_COST - before) / cost)),
  );
  return <m.div style={{ scaleX }} className="h-full origin-left rounded-full bg-lamp" />;
}
