"use client";

import { m, useScroll, useTransform, type MotionValue } from "motion/react";
import { useRef } from "react";
import { usePrefersReducedMotion } from "@/components/motion/use-prefers-reduced-motion";
import { BlockStoryPlan } from "./BlockStoryPlan";
import { clamp, dollars, STAGE_COUNT, stageProgress, STORY_COST } from "./block-story";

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
    text: "Same street, same trip, now open from door to door. AccessForge looks for the groups of repairs that do this for the most people.",
  },
] as const;

/**
 * The problem, told by scrolling: a street plan stays in view while five short passages go by, and
 * the scroll position plays the plan forwards or back. The passages carry the whole story as text,
 * so the plan is decorative. Reduced motion shows each stage finished, with nothing in between.
 */
export function BlockStory() {
  const listRef = useRef<HTMLOListElement>(null);
  const isInstant = usePrefersReducedMotion();
  const { scrollYProgress } = useScroll({ target: listRef, offset: ["start 0.7", "end 0.7"] });
  const progress = useTransform(scrollYProgress, (value) =>
    isInstant ? Math.ceil(value * STAGE_COUNT) / STAGE_COUNT : value,
  );
  return (
    <section
      aria-labelledby="block-story-heading"
      className="af-on-dark -mx-4 bg-ink px-4 text-surface sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8"
    >
      <div className="mx-auto max-w-7xl pt-16 lg:grid lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-14 lg:pt-0">
        <h2
          id="block-story-heading"
          className="af-display text-5xl leading-[0.95] text-surface sm:text-6xl lg:col-start-1 lg:row-start-1 lg:pt-28"
        >
          Three small barriers can end a trip
        </h2>
        <div
          aria-hidden="true"
          className="sticky top-0 z-10 bg-ink py-4 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:flex lg:h-dvh lg:flex-col lg:justify-center"
        >
          <BlockStoryPlan progress={progress} />
          <CostBar progress={progress} />
        </div>
        <ol ref={listRef} className="lg:col-start-1 lg:row-start-2">
          {STAGES.map((stage) => (
            <li
              key={stage.title}
              className="flex min-h-[62vh] flex-col justify-center lg:min-h-[80vh]"
            >
              <h3 className="af-display text-4xl leading-none text-surface sm:text-5xl">
                {stage.title}
              </h3>
              <p className="mt-4 max-w-md text-lg leading-relaxed text-sidebar-muted">
                {stage.text}
              </p>
            </li>
          ))}
        </ol>
      </div>
      <p className="mx-auto max-w-7xl border-t border-sidebar-raised py-6 text-sm text-sidebar-muted">
        An illustrated corner, not a real place or a quote. Curb ramp price from the City of San
        Diego, slab repair price from the City of Sierra Madre.
      </p>
    </section>
  );
}

/** What the repairs cost, ticking up as the reader scrolls. */
function CostBar({ progress }: { readonly progress: MotionValue<number> }) {
  const share = useTransform(progress, (value) => stageProgress(value, 2));
  const amount = useTransform(share, (value) => dollars(value * STORY_COST));
  const opacity = useTransform(share, (value) => 0.65 + 0.35 * clamp(value * 8));
  return (
    <m.div style={{ opacity }} className="mt-3 flex items-center gap-4 sm:mt-5">
      <p className="w-24 shrink-0 font-display text-3xl leading-none font-bold text-marker tabular-nums sm:w-36 sm:text-5xl">
        <m.span>{amount}</m.span>
      </p>
      <div className="h-3 flex-1 overflow-hidden rounded-sm bg-sidebar-raised sm:h-4">
        <m.div style={{ scaleX: share }} className="h-full origin-left bg-marker" />
      </div>
    </m.div>
  );
}
