"use client";

import { useEffect, useMemo, useState } from "react";
import type { LngLat } from "@/lib/barriers";
import { CITIES, type City } from "@/lib/cities";
import {
  DOLLAR_STEP,
  MAX_DOLLARS,
  formatDollars,
  improvedTrip,
  nodePositions,
  repairsCost,
  placeStops,
  tripPast,
} from "@/lib/city-planning";
import {
  fetchPlan,
  formatNumber,
  recommended,
  repairName,
  repairSummary,
  type CityDataset,
  type Network,
  type Plan,
} from "@/lib/planning-api";
import { fetchStreetRoute, type StreetRouteAnalysis } from "@/lib/routing-api";
import {
  RouteComparison,
  STOP_LABELS,
  StopPicker,
  type PickedStops,
  type StopKey,
} from "./CityRoute";
import { PlanMap, PlanMapKey } from "./PlanMap";
import { TD, TH } from "./result-styles";

const DEFAULT_SLUG = "fremont";
// Barriers in this model only block wheelchair users, so only their routes can change.
const PROFILE = "wheelchair";
const NO_REPAIRS: readonly string[] = [];
const SLIDER_REST_MS = 300;

/** The latest answer for `key`, so an old city or trip never shows as the current one. */
type Loaded<T> = { readonly key: string; readonly data?: T; readonly error?: string };

function useLoaded<T>(key: string, load: (signal: AbortSignal) => Promise<T>): Partial<Loaded<T>> {
  const [result, setResult] = useState<Loaded<T> | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) setResult({ key, data });
      })
      .catch((reason: unknown) => {
        if (controller.signal.aborted) return;
        setResult({
          key,
          error: reason instanceof Error ? reason.message : "The service did not answer.",
        });
      });
    return () => controller.abort();
    // `key` names everything `load` depends on.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return result?.key === key ? result : {};
}

/** Waits until the slider rests, then plans that budget on the network already on screen. */
async function fetchPlanAt(
  dataset: CityDataset,
  dollars: number,
  snapshotId: string | undefined,
  signal: AbortSignal,
  equityWeighting: boolean,
): Promise<Plan> {
  await new Promise((resolve) => setTimeout(resolve, SLIDER_REST_MS));
  signal.throwIfAborted();
  const plan = await fetchPlan(dataset, dollars, signal, equityWeighting);
  if (plan.snapshot_id !== snapshotId)
    throw new Error("The city's data changed while loading. Try again.");
  return plan;
}

export function CityPlanner() {
  const [slug, setSlug] = useState(DEFAULT_SLUG);
  const [equityWeighting, setEquityWeighting] = useState(true);
  const [attempt, setAttempt] = useState(0);
  const city = CITIES.find((item) => item.slug === slug) ?? CITIES[0];
  const dataset: CityDataset = `city:${city.slug}`;
  const { data: largest, error } = useLoaded(`${dataset} ${attempt} ${equityWeighting}`, (signal) =>
    fetchPlan(dataset, MAX_DOLLARS, signal, equityWeighting),
  );
  const reload = () => setAttempt((count) => count + 1);
  return (
    <section aria-labelledby="city-planner-heading" className="space-y-6">
      <h2 id="city-planner-heading" className="af-h2">
        Plan repairs on the city map
      </h2>
      <p className="max-w-prose text-muted">
        Modeled estimates on OpenStreetMap streets with unverified barriers. Not an inspection, a
        bid, or a safe route.
      </p>
      <label className="af-label">
        City
        <select
          className="af-select"
          value={slug}
          onChange={(event) => setSlug(event.target.value)}
        >
          {CITIES.map((item) => (
            <option key={item.slug} value={item.slug}>
              {item.name}
            </option>
          ))}
        </select>
      </label>
      <label className="flex min-h-11 items-center gap-3">
        <input
          type="checkbox"
          checked={equityWeighting}
          onChange={(event) => setEquityWeighting(event.target.checked)}
        />
        Prioritize repairs near clinics, transit stops, and schools
      </label>
      {error ? (
        <PlanError message={error} onRetry={reload} />
      ) : largest ? (
        <CityPlan
          key={dataset}
          city={city}
          dataset={dataset}
          largest={largest}
          onReload={reload}
          equityWeighting={equityWeighting}
        />
      ) : (
        <p role="status" className="text-muted">
          Loading the plans for {city.name}…
        </p>
      )}
    </section>
  );
}

function PlanError({
  message,
  onRetry,
}: {
  readonly message: string;
  readonly onRetry: () => void;
}) {
  return (
    <div role="alert" className="rounded-lg border border-warning bg-warning-soft p-4 text-ink">
      <p>{message}</p>
      <button
        type="button"
        className="mt-2 min-h-11 font-semibold text-accent underline"
        onClick={onRetry}
      >
        Try again
      </button>
    </div>
  );
}

/** The trip the largest plan improves, or one that passes its first repair. */
function suggestedStops(largest: Plan): PickedStops {
  const { network } = largest;
  const best = recommended(largest);
  const trip = improvedTrip(best, PROFILE) ?? tripPast(network, best.selected_repair_ids[0]);
  return {
    start: placeStops(network, network.origins).find((stop) => stop.id === trip?.origin),
    end: placeStops(network, network.destinations).find((stop) => stop.id === trip?.destination),
  };
}

function CityPlan({
  city,
  dataset,
  largest,
  onReload,
  equityWeighting,
}: {
  readonly city: City;
  readonly dataset: CityDataset;
  /** The plan for the full budget; it loads first and sets the network on screen. */
  readonly largest: Plan;
  readonly equityWeighting: boolean;
  readonly onReload: () => void;
}) {
  const [dollars, setDollars] = useState(MAX_DOLLARS);
  const [picked, setPicked] = useState<PickedStops>({});
  const [active, setActive] = useState<StopKey>("start");
  const { network, snapshot_id: snapshotId } = largest;
  const { data: smaller, error: planError } = useLoaded<Plan | null>(String(dollars), (signal) =>
    dollars === MAX_DOLLARS
      ? Promise.resolve(null)
      : fetchPlanAt(dataset, dollars, snapshotId, signal, equityWeighting),
  );
  const plan = dollars === MAX_DOLLARS ? largest : smaller;
  const chosenIds = plan ? recommended(plan).selected_repair_ids : NO_REPAIRS;
  // The trip stays put while the slider moves, so before and after compare the same journey.
  const suggested = useMemo(() => suggestedStops(largest), [largest]);
  const stops = useMemo(() => ({ ...suggested, ...picked }), [suggested, picked]);
  const { start, end } = stops;
  const budget = plan?.budget;
  const { data: analysis, error } = useLoaded<StreetRouteAnalysis | null>(
    JSON.stringify([budget, start, end]),
    async (signal) =>
      start && end && budget !== undefined
        ? fetchStreetRoute(
            { dataset, start, end, profile: PROFILE, budget, snapshotId, equityWeighting },
            signal,
          )
        : null,
  );
  const routes = useMemo(
    () =>
      analysis
        ? { before: analysis.current.geometry, after: analysis.after_repairs.geometry }
        : null,
    [analysis],
  );

  function pickOnMap(point: LngLat) {
    setPicked((previous) => ({ ...previous, [active]: point }));
    setActive(active === "start" ? "end" : "start");
  }

  return (
    <div className="space-y-6">
      <BudgetSlider dollars={dollars} onChange={setDollars} />
      {planError ? (
        <PlanError message={planError} onRetry={onReload} />
      ) : (
        <PlanSummary plan={plan} largest={largest} dollars={dollars} />
      )}
      {nodePositions(network).size > 0 ? (
        <>
          <StopPicker
            network={network}
            stops={stops}
            active={active}
            onActiveChange={setActive}
            onPick={(key, stop) => setPicked((previous) => ({ ...previous, [key]: stop }))}
          />
          <PlanMap
            network={network}
            chosenIds={chosenIds}
            stops={stops}
            routes={routes}
            center={city.center}
            pickLabel={STOP_LABELS[active]}
            onPick={pickOnMap}
          />
          <PlanMapKey />
          <RouteComparison
            network={network}
            analysis={budget === undefined ? undefined : analysis}
            error={error}
            onReload={onReload}
          />
        </>
      ) : (
        <p className="rounded-lg border border-warning bg-warning-soft p-4 text-ink">
          The planning service does not send map positions yet, so this plan is shown as a list
          without routes.
        </p>
      )}
      <RepairList network={network} chosenIds={chosenIds} />
    </div>
  );
}

function BudgetSlider({
  dollars,
  onChange,
}: {
  readonly dollars: number;
  readonly onChange: (dollars: number) => void;
}) {
  return (
    <div className="af-panel p-5">
      <label htmlFor="city-budget" className="flex justify-between gap-4 font-semibold text-ink">
        <span>Repair budget</span>
        <output htmlFor="city-budget">{formatDollars(dollars)}</output>
      </label>
      <input
        id="city-budget"
        type="range"
        min={0}
        max={MAX_DOLLARS}
        step={DOLLAR_STEP}
        value={dollars}
        aria-valuetext={formatDollars(dollars)}
        aria-describedby="city-budget-note"
        className="mt-2 h-11 w-full accent-accent"
        onChange={(event) => onChange(Number(event.target.value))}
      />
      <p id="city-budget-note" className="text-sm text-muted">
        Costs are modeled from typical US city prices per repair, not local bids.
      </p>
    </div>
  );
}

function PlanSummary({
  plan,
  largest,
  dollars,
}: {
  readonly plan: Plan | null | undefined;
  readonly largest: Plan;
  readonly dollars: number;
}) {
  const { network } = largest;
  if (!network.repairs.length)
    return (
      <p role="status" className="font-medium text-ink">
        No recorded barrier blocks wheelchair users on this network, so there is nothing to repair.
        That can also mean nobody has recorded one yet.
      </p>
    );
  if (!plan)
    return (
      <p role="status" className="font-medium text-ink">
        Planning for {formatDollars(dollars)}…
      </p>
    );
  const best = recommended(plan);
  const count = best.selected_repair_ids.length;
  if (!count)
    return (
      <p role="status" className="font-medium text-ink">
        The planner selected no repairs at {formatDollars(dollars)}.
      </p>
    );
  const cost = repairsCost(network, best.selected_repair_ids);
  return (
    <p role="status" className="font-medium text-ink">
      Chosen: {count} {count === 1 ? "repair" : "repairs"}, marked in the list below. Typical cost{" "}
      {formatDollars(cost.typical)}, range {formatDollars(cost.low)} to {formatDollars(cost.high)}.
      Modeled access {formatNumber(plan.accessibility_before)} to{" "}
      {formatNumber(best.accessibility_after)}.
    </p>
  );
}

function RepairList({
  network,
  chosenIds,
}: {
  readonly network: Network;
  readonly chosenIds: readonly string[];
}) {
  const chosenFirst = [...network.repairs].sort(
    (a, b) => Number(chosenIds.includes(b.id)) - Number(chosenIds.includes(a.id)),
  );
  return (
    <div
      role="region"
      aria-label="Repairs on the map, scrollable table"
      tabIndex={0}
      className="max-h-96 overflow-auto rounded-lg border border-line bg-surface"
    >
      <table className="w-full border-collapse text-sm">
        <caption className="sr-only">Every repair on the map, chosen repairs first</caption>
        <thead>
          <tr>
            {["Repair", "Plan", "Barrier", "Typical cost"].map((heading) => (
              <th key={heading} scope="col" className={TH}>
                {heading}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {chosenFirst.map(({ id }) => {
            const cost = repairsCost(network, [id]);
            const isChosen = chosenIds.includes(id);
            return (
              <tr key={id} className={isChosen ? "bg-accent-soft font-semibold" : undefined}>
                <th scope="row" className={`${TD} text-left text-ink`}>
                  {repairName(network, id)}
                </th>
                <td className={TD}>{isChosen ? "✓ Chosen" : "Not chosen"}</td>
                <td className={TD}>{repairSummary(network, id)}</td>
                <td className={TD}>{formatDollars(cost.typical)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
