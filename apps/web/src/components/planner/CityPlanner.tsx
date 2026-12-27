"use client";

import { useState } from "react";
import { preload } from "react-dom";
import { CITIES } from "@/lib/cities";
import { MAX_DOLLARS } from "@/lib/city-planning";
import { DATASET_LABELS, fetchPlan, type CityDataset } from "@/lib/planning-api";
import { Skeleton } from "@/components/ui/Skeleton";
import { Switch } from "@/components/ui/Switch";
import { CityPlan } from "./CityPlan";
import { PICTURES } from "./intersection";
import { PlanError } from "./PlanError";
import { useLoaded } from "./use-loaded";

const DEFAULT_SLUG = "fremont";
/** The cities whose streets the planning service has. */
const CHOICES = CITIES.filter(({ slug }) => `city:${slug}` in DATASET_LABELS).toSorted(
  (a, b) => Number(b.slug === DEFAULT_SLUG) - Number(a.slug === DEFAULT_SLUG),
);

export function CityPlanner() {
  // Loaded while the plan is worked out, so the first repairs do not rise unseen.
  Object.values(PICTURES).forEach((picture) =>
    preload(picture, { as: "image", fetchPriority: "low" }),
  );
  const [slug, setSlug] = useState(DEFAULT_SLUG);
  const [equityWeighting, setEquityWeighting] = useState(true);
  const [attempt, setAttempt] = useState(0);
  const city = CITIES.find((item) => item.slug === slug) ?? CITIES[0];
  const dataset: CityDataset = `city:${city.slug}`;
  const { data: opening, error } = useLoaded(`${dataset} ${attempt} ${equityWeighting}`, (signal) =>
    fetchPlan(dataset, MAX_DOLLARS, signal, equityWeighting),
  );
  const reload = () => setAttempt((count) => count + 1);
  return (
    <section aria-labelledby="city-planner-heading">
      <h2 id="city-planner-heading" className="af-h2">
        Plan repairs on the city map
      </h2>
      <p className="mt-3 max-w-[62ch] text-muted">
        Modeled estimates on OpenStreetMap streets with unverified barriers. Not an inspection, a
        bid, or a safe route.
      </p>
      <div className="mt-6 mb-5 flex flex-wrap items-center justify-between gap-x-8 gap-y-3">
        <label className="af-label w-full sm:w-auto">
          City
          <select
            className="af-select"
            value={slug}
            onChange={(event) => setSlug(event.target.value)}
          >
            {CHOICES.map((item) => (
              <option key={item.slug} value={item.slug}>
                {item.name}
              </option>
            ))}
          </select>
        </label>
        {/* Saved plans were worked out one way only. */}
        {opening?.saved ? null : (
          <Switch isOn={equityWeighting} onToggle={setEquityWeighting}>
            Prioritize repairs near clinics, transit stops, and schools
          </Switch>
        )}
      </div>
      {error ? (
        <PlanError message={error} onRetry={reload} />
      ) : opening ? (
        <CityPlan
          key={dataset}
          city={city}
          dataset={dataset}
          opening={opening}
          onReload={reload}
          equityWeighting={equityWeighting}
        />
      ) : (
        <PlanSkeleton label={`Loading the plans for ${city.name}…`} />
      )}
    </section>
  );
}

/** The console's own outline: map, slider, then the intersection beside the numbers. */
function PlanSkeleton({ label }: { readonly label: string }) {
  return (
    <div className="af-card grid gap-px overflow-hidden rounded-panel lg:grid-cols-[minmax(0,1fr)_24rem]">
      <Skeleton label={label} className="af-night h-[46svh] min-h-80 lg:col-span-2 lg:h-[33rem]" />
      <div aria-hidden="true" className="af-skeleton h-48 lg:col-span-2" />
      <div aria-hidden="true" className="af-skeleton h-72 lg:h-[44rem]" />
      <div aria-hidden="true" className="af-skeleton h-72 lg:h-auto" />
    </div>
  );
}
