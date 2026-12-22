"use client";

import { useMemo, useState } from "react";
import type { LngLat } from "@/lib/barriers";
import type { City } from "@/lib/cities";
import { MAX_DOLLARS, improvedTrip, nodePositions, tripPast, type Stop } from "@/lib/city-planning";
import {
  fetchPlan,
  fetchSavedPlan,
  recommended,
  type CityDataset,
  type Plan,
} from "@/lib/planning-api";
import {
  fetchSavedStreetRoute,
  fetchStreetRoute,
  type StreetRouteAnalysis,
} from "@/lib/routing-api";
import { WHEELCHAIR_PROFILE } from "@/lib/places-reconnected";
import { Notice } from "@/components/ui/Notice";
import { Odometer } from "@/components/ui/Odometer";
import { BudgetSlider } from "./BudgetSlider";
import {
  RouteComparison,
  STOP_LABELS,
  StopPicker,
  listedStops,
  type PickedStops,
  type StopKey,
} from "./CityRoute";
import { ImpactPanel } from "./ImpactPanel";
import { impactWords, planImpact } from "./PlacesReconnected";
import { PlanError } from "./PlanError";
import { PlanMap, PlanMapKey } from "./PlanMap";
import { RepairList } from "./RepairList";
import { useLoaded } from "./use-loaded";

const NO_REPAIRS: readonly string[] = [];
const SLIDER_REST_MS = 300;
const DAY = new Intl.DateTimeFormat("en-US", { dateStyle: "long" });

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

/** The trip the opening plan improves, or one that passes its first repair. */
function suggestedStops(opening: Plan): PickedStops {
  const { network, saved } = opening;
  const best = recommended(opening);
  const trip =
    saved?.trip ??
    improvedTrip(best, WHEELCHAIR_PROFILE) ??
    tripPast(network, best.selected_repair_ids[0]);
  const listed = listedStops(network);
  return {
    start: listed.start.find(({ stop }) => stop.id === trip?.origin)?.stop,
    end: listed.end.find(({ stop }) => stop.id === trip?.destination)?.stop,
  };
}

/** The listed stop closest to a point; near enough on a flat map of one neighborhood. */
function nearest(stops: readonly Stop[], { lng, lat }: LngLat): Stop | undefined {
  const shrink = Math.cos((lat * Math.PI) / 180);
  const away = (stop: Stop) => Math.hypot((stop.lng - lng) * shrink, stop.lat - lat);
  return stops.toSorted((a, b) => away(a) - away(b))[0];
}

/**
 * One city's console. Live, each budget is asked for when the slider rests. A saved plan has every
 * step at hand, so map, numbers and routes follow the slider as it moves.
 */
export function CityPlan({
  city,
  dataset,
  opening,
  onReload,
  equityWeighting,
}: {
  readonly city: City;
  readonly dataset: CityDataset;
  /** The plan for MAX_DOLLARS; it loads first and sets the network on screen. */
  readonly opening: Plan;
  readonly equityWeighting: boolean;
  readonly onReload: () => void;
}) {
  const [dollars, setDollars] = useState(MAX_DOLLARS);
  const [picked, setPicked] = useState<PickedStops>({});
  const [active, setActive] = useState<StopKey>("start");
  const { network, saved, snapshot_id: snapshotId } = opening;
  const { data: steps } = useLoaded<readonly Plan[]>(dataset, () =>
    Promise.all(
      saved
        ? [0, ...saved.steps.map(({ cost }) => cost)].map((cost) => fetchSavedPlan(dataset, cost))
        : [],
    ),
  );
  const { data: asked, error: planError } = useLoaded<Plan | null>(
    saved ? "saved" : String(dollars),
    (signal) =>
      saved || dollars === MAX_DOLLARS
        ? Promise.resolve(null)
        : fetchPlanAt(dataset, dollars, snapshotId, signal, equityWeighting),
  );
  const plan = useMemo(() => {
    if (dollars === opening.budget) return opening;
    if (!saved) return asked;
    const step = steps?.findLast(({ budget }) => budget <= dollars);
    return step && { ...step, budget: dollars };
  }, [dollars, opening, saved, steps, asked]);
  // The numbers roll from the last finished plan to the next one, never through a gap.
  const [shownPlan, setShownPlan] = useState(opening);
  if (plan && plan !== shownPlan) setShownPlan(plan);
  // The same repairs at another budget stay the same list, so the map leaves them alone.
  const chosenKey = (plan ? recommended(plan).selected_repair_ids : NO_REPAIRS).join(" ");
  const chosenIds = useMemo(() => (chosenKey ? chosenKey.split(" ") : NO_REPAIRS), [chosenKey]);

  // The trip stays put while the slider moves, so before and after compare the same journey.
  const suggested = useMemo(() => suggestedStops(opening), [opening]);
  const listed = useMemo(() => listedStops(network, saved), [network, saved]);
  const stops = useMemo(() => ({ ...suggested, ...picked }), [suggested, picked]);
  const { start, end } = stops;
  const budget = plan?.budget;
  const { data: analysis, error } = useLoaded<StreetRouteAnalysis | null>(
    // A saved route changes only with the repairs, a live one is asked for at each budget.
    JSON.stringify([saved ? chosenKey : budget, start, end]),
    async (signal) => {
      if (!start || !end || budget === undefined) return null;
      const profile = WHEELCHAIR_PROFILE;
      return saved
        ? fetchSavedStreetRoute(dataset, { start: start.id!, end: end.id!, profile, budget })
        : fetchStreetRoute(
            { dataset, start, end, profile, budget, snapshotId, equityWeighting },
            signal,
          );
    },
  );
  const shape = analysis
    ? JSON.stringify([analysis.current.geometry, analysis.after_repairs.geometry])
    : null;
  // Compared by shape: the same streets again are not a new route to draw.
  const routes = useMemo(() => {
    if (!shape) return null;
    const [before, after] = JSON.parse(shape);
    return { before, after };
  }, [shape]);

  function pickOnMap(point: LngLat) {
    const stop = saved
      ? nearest(
          listed[active].map((item) => item.stop),
          point,
        )
      : point;
    setPicked((previous) => ({ ...previous, [active]: stop }));
    setActive(active === "start" ? "end" : "start");
  }

  const hasMap = nodePositions(network).size > 0;
  const impact = impactWords(planImpact(shownPlan));
  return (
    <div className="space-y-6">
      <div className="af-card grid overflow-hidden rounded-panel lg:grid-cols-[minmax(0,1fr)_24rem]">
        {hasMap ? (
          <PlanMap
            network={network}
            chosenIds={chosenIds}
            stops={stops}
            routes={routes}
            center={city.center}
            pickLabel={STOP_LABELS[active]}
            onPick={pickOnMap}
          >
            {/* On a phone the numbers are below the slider, so the map carries the one that counts. */}
            <p
              aria-hidden="true"
              className="af-glass absolute top-3 left-3 z-20 flex h-13 items-center gap-2 rounded-full px-4 text-small font-semibold text-ink lg:hidden"
            >
              <span className="af-h3 text-[1.625rem] text-accent">
                <Odometer text={impact.figure} />
              </span>
              {impact.unit}
            </p>
          </PlanMap>
        ) : (
          <p className="grid place-items-center p-8 text-center text-muted">
            The planning service does not send map positions yet, so this plan is shown as a list
            without routes.
          </p>
        )}
        <div className="af-divider border-y p-5 sm:px-7 sm:py-6 lg:order-last lg:col-span-2 lg:border-b-0">
          <BudgetSlider
            dollars={dollars}
            max={saved?.largest_budget}
            steps={saved?.steps}
            onChange={setDollars}
          />
        </div>
        {planError ? (
          <PlanError message={planError} onRetry={onReload} isBare />
        ) : network.repairs.length ? (
          <ImpactPanel plan={shownPlan} isUpdating={!plan} />
        ) : (
          <p className="p-7 text-muted">There is no repair to choose in {city.name}.</p>
        )}
      </div>
      {hasMap ? <PlanMapKey /> : null}
      {saved ? (
        <Notice label="Saved plan">
          The live planning service is offline, so these are the plans the same engine worked out on{" "}
          {DAY.format(new Date(saved.computed_at))}. They give repairs near clinics, transit stops
          and schools more weight.
          {hasMap
            ? " Trips run between the listed homes and places; a click on the map picks the nearest one."
            : ""}
        </Notice>
      ) : null}
      <div className="grid gap-6 lg:grid-cols-2">
        {hasMap ? (
          <section aria-labelledby="city-routes-heading" className="af-card space-y-6 p-5 sm:p-7">
            <h3 id="city-routes-heading" className="af-h3">
              Wheelchair route before and after
            </h3>
            <RouteComparison
              network={network}
              analysis={budget === undefined ? undefined : analysis}
              error={error}
              onReload={onReload}
            />
            <StopPicker
              listed={listed}
              stops={stops}
              active={active}
              onActiveChange={setActive}
              onPick={(key, stop) => setPicked((previous) => ({ ...previous, [key]: stop }))}
            />
          </section>
        ) : null}
        <RepairList
          plan={plan}
          network={network}
          dollars={dollars}
          className={hasMap ? "" : "lg:col-span-2"}
        />
      </div>
    </div>
  );
}
