"use client";

import { useRef, type ReactNode } from "react";
import { useScrolledPart } from "@/components/motion/use-scrolled-part";
import { Odometer } from "@/components/ui/Odometer";
import { Segments } from "@/components/ui/Segments";
import { dollars, UNIT_COSTS } from "./block-story";
import { SCENARIOS, type ScenarioId } from "./repair-scenarios";
import { StreetRide } from "./StreetRide";

/** One scroll plays all scenarios. In each the truck comes and the rider gets as far as possible. */
const PLAYS_S = SCENARIOS.length * 4;
const CHOICES = SCENARIOS.map(({ id, label }) => ({ value: id, label }));

/**
 * Repair neither corner, one, or both, and watch how far the same trip gets. The street stays in
 * view while scrolling plays the three scenarios in order; the buttons jump straight to one.
 */
export function RepairStory({
  heading,
  skyline,
}: {
  readonly heading?: ReactNode;
  readonly skyline?: ReactNode;
}) {
  const trackRef = useRef<HTMLDivElement>(null);
  const { part, goTo } = useScrolledPart(trackRef, SCENARIOS.length);
  const scenario = SCENARIOS[part] ?? SCENARIOS[0];
  const choose = (chosen: ScenarioId) => goTo(SCENARIOS.findIndex(({ id }) => id === chosen));
  const isOpen = scenario.id === "both";
  return (
    <>
      <div ref={trackRef} data-paced={PLAYS_S}>
        {heading}
        {/* On a window too short for all of it, the street and its caption stay in view. */}
        <div className="sticky top-[min(6.5rem,100svh-31rem)]">
          <div className="flex flex-wrap items-end justify-between gap-x-12 gap-y-6 pb-6">
            <Segments
              label="Choose a scenario"
              segments={CHOICES}
              value={scenario.id}
              onChange={choose}
              className="w-full sm:w-auto"
            />
            <dl className="flex gap-10 *:flex *:flex-col-reverse">
              <div>
                <dt className="text-small text-muted">spent on ramps</dt>
                <dd className="af-display text-h2">
                  <Odometer text={dollars(scenario.fixed * UNIT_COSTS.curb_ramp)} />
                </dd>
              </div>
              <div>
                <dt className="text-small text-muted">{isOpen ? "trip opened" : "trips opened"}</dt>
                <dd className={`af-display text-h2 ${isOpen ? "text-primary" : "text-error"}`}>
                  <Odometer text={isOpen ? "1" : "0"} />
                </dd>
              </div>
            </dl>
          </div>
          <StreetRide fixed={scenario.fixed} summary={scenario.summary} skyline={skyline} />
        </div>
        <div className="h-[180svh]" />
      </div>
      <ol className="mt-12 grid gap-8 md:grid-cols-3 md:gap-10">
        {SCENARIOS.map(({ id, label, detail }) => {
          const isActive = id === scenario.id;
          return (
            <li key={id} aria-current={isActive ? "step" : undefined}>
              <span className="block h-1 overflow-hidden rounded-full bg-raised">
                {isActive ? (
                  <span className="af-fill block h-full rounded-full bg-primary" />
                ) : null}
              </span>
              <h3 className={`af-h3 mt-5 ${isActive ? "text-primary" : ""}`}>{label}</h3>
              <p className={`mt-2 ${isActive ? "text-ink" : "text-muted"}`}>{detail}</p>
            </li>
          );
        })}
      </ol>
    </>
  );
}
