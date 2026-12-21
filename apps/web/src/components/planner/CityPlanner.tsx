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
  planWithin,
  repairsCost,
  placeStops,
  tripPast,
} from "@/lib/city-planning";
import {
  PILOT_BUDGETS,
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

async function fetchCityPlans(dataset: CityDataset, signal: AbortSignal): Promise<readonly Plan[]> {
  const plans = await Promise.all(
    PILOT_BUDGETS.filter((units) => units > 0).map((units) => fetchPlan(dataset, units, signal)),
  );
  if (new Set(plans.map((plan) => plan.snapshot_id)).size > 1)
    throw new Error("The city's data changed while loading. Try again.");
  return plans;
}

export function CityPlanner() {
  const [slug, setSlug] = useState(DEFAULT_SLUG);
  const [attempt, setAttempt] = useState(0);
  const city = CITIES.find((item) => item.slug === slug) ?? CITIES[0];
  const dataset: CityDataset = `city:${city.slug}`;
  const { data: plans, error } = useLoaded(`${dataset} ${attempt}`, (signal) =>
    fetchCityPlans(dataset, signal),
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
      {error ? (
        <div role="alert" className="rounded-lg border border-warning bg-warning-soft p-4 text-ink">
          <p>{error}</p>
          <button
            type="button"
            className="mt-2 min-h-11 font-semibold text-accent underline"
            onClick={reload}
          >
            Try again
          </button>
        </div>
      ) : plans ? (
        <CityPlan key={dataset} city={city} dataset={dataset} plans={plans} onReload={reload} />
      ) : (
        <p role="status" className="text-muted">
          Loading the plans for {city.name}…
        </p>
      )}
    </section>
  );
}

/** The trip the largest plan improves, or one that passes its first repair. */
function suggestedStops(plans: readonly Plan[]): PickedStops {
  const { network } = plans[0];
  const largest = recommended(plans[plans.length - 1]);
  const trip = improvedTrip(largest, PROFILE) ?? tripPast(network, largest.selected_repair_ids[0]);
  return {
    start: placeStops(network, network.origins).find((stop) => stop.id === trip?.origin),
    end: placeStops(network, network.destinations).find((stop) => stop.id === trip?.destination),
  };
}

function CityPlan({
  city,
  dataset,
  plans,
  onReload,
}: {
  readonly city: City;
  readonly dataset: CityDataset;
  readonly plans: readonly Plan[];
  readonly onReload: () => void;
}) {
  const [dollars, setDollars] = useState(MAX_DOLLARS);
  const [picked, setPicked] = useState<PickedStops>({});
  const [active, setActive] = useState<StopKey>("start");
  const plan = planWithin(plans, dollars);
  const { network, snapshot_id: snapshotId } = plans[0];
  const chosenIds = plan ? recommended(plan).selected_repair_ids : NO_REPAIRS;
  // The trip stays put while the slider moves, so before and after compare the same journey.
  const suggested = useMemo(() => suggestedStops(plans), [plans]);
  const stops = useMemo(() => ({ ...suggested, ...picked }), [suggested, picked]);
  const { start, end } = stops;
  const units = plan?.budget ?? 0;
  const { data: analysis, error } = useLoaded<StreetRouteAnalysis | null>(
    JSON.stringify([units, start, end]),
    async (signal) =>
      start && end
        ? fetchStreetRoute(
            { dataset, start, end, profile: PROFILE, budget: units, snapshotId },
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
      <PlanSummary plan={plan} plans={plans} dollars={dollars} />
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
            analysis={analysis}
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
        Costs are typical US city prices per repair, not local bids. The service plans at most{" "}
        {Math.max(...PILOT_BUDGETS)} repairs, so some money can be left over.
      </p>
    </div>
  );
}

function PlanSummary({
  plan,
  plans,
  dollars,
}: {
  readonly plan: Plan | null;
  readonly plans: readonly Plan[];
  readonly dollars: number;
}) {
  const { network } = plans[0];
  if (!network.repairs.length)
    return (
      <p role="status" className="font-medium text-ink">
        No recorded barrier blocks wheelchair users on this network, so there is nothing to repair.
        That can also mean nobody has recorded one yet.
      </p>
    );
  // Not a matter of money: the service itself chose nothing at any budget.
  if (plans.every((item) => !recommended(item).selected_repair_ids.length))
    return (
      <p role="status" className="font-medium text-ink">
        The planning service found no repairs that improve modeled access here, at any budget.
      </p>
    );
  if (!plan)
    return (
      <p role="status" className="font-medium text-ink">
        No plan with a known cost fits {formatDollars(dollars)}. Nothing is chosen.
      </p>
    );
  const best = recommended(plan);
  const cost = repairsCost(network, best.selected_repair_ids);
  const names = best.selected_repair_ids.map((id) => repairName(network, id)).join(" and ");
  return (
    <p role="status" className="font-medium text-ink">
      Chosen: {names}.{" "}
      {cost
        ? `Typical cost ${formatDollars(cost.typical)}, range ${formatDollars(cost.low)} to ${formatDollars(cost.high)}. `
        : ""}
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
                <td className={TD}>{cost ? formatDollars(cost.typical) : "No cost estimate"}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
