"use client";

import { useState, type ReactNode } from "react";
import { Odometer } from "@/components/ui/Odometer";
import { Segments } from "@/components/ui/Segments";
import { dollars, UNIT_COSTS } from "./block-story";
import { SCENARIOS, type ScenarioId } from "./repair-scenarios";
import { StreetRide } from "./StreetRide";

const CHOICES = SCENARIOS.map(({ id, label }) => ({ value: id, label }));

/** Repair neither corner, one, or both, and watch how far the same trip gets. */
export function RepairStory({ skyline }: { readonly skyline?: ReactNode }) {
  const [chosen, setChosen] = useState<ScenarioId>("today");
  const scenario = SCENARIOS.find(({ id }) => id === chosen) ?? SCENARIOS[0];
  const isOpen = scenario.id === "both";
  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-x-12 gap-y-6 pb-6">
        <Segments
          label="Choose a scenario"
          segments={CHOICES}
          value={chosen}
          onChange={setChosen}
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
            <dd className={`af-display text-h2 ${isOpen ? "text-success" : "text-blocked"}`}>
              <Odometer text={isOpen ? "1" : "0"} />
            </dd>
          </div>
        </dl>
      </div>
      <StreetRide fixed={scenario.fixed} summary={scenario.summary} skyline={skyline} />
      <ol className="mt-12 grid gap-8 md:grid-cols-3 md:gap-10">
        {SCENARIOS.map(({ id, label, detail }) => {
          const isActive = id === scenario.id;
          return (
            <li key={id} aria-current={isActive ? "step" : undefined}>
              <span className="block h-1 overflow-hidden rounded-full bg-raised">
                {isActive ? <span className="af-fill block h-full rounded-full bg-lamp" /> : null}
              </span>
              <h3 className={`af-h3 mt-5 ${isActive ? "text-lamp-hot" : ""}`}>{label}</h3>
              <p className={`mt-2 ${isActive ? "text-ink" : "text-muted"}`}>{detail}</p>
            </li>
          );
        })}
      </ol>
    </>
  );
}
