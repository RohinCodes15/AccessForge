"use client";

import { useMemo } from "react";
import { STOP_LABELS, listedStops, type StopKey } from "@/components/planner/CityRoute";
import { NetworkDiagram } from "@/components/planner/NetworkDiagram";
import { PlanMap } from "@/components/planner/PlanMap";
import { useLoaded } from "@/components/planner/use-loaded";
import type { PlanRoutes } from "@/components/planner/use-route-layers";
import { findCity } from "@/lib/cities";
import type { Stop, Trip } from "@/lib/city-planning";
import { citySlug, type Plan } from "@/lib/planning-api";
import {
  fetchSavedStreetRoute,
  fetchStreetRoute,
  type RouteAnalysis,
  type StreetRouteOutcome,
} from "@/lib/routing-api";
import { nearestStop, tripEnds } from "@/lib/trips";

const NO_REPAIRS: readonly string[] = [];

type StageProps = {
  readonly plan: Plan;
  readonly trip: Trip;
  /** Missing until the route was checked for exactly this trip. */
  readonly analysis: RouteAnalysis | null;
  /** Which end the next click on the map sets. */
  readonly active: StopKey;
  readonly onPick: (key: StopKey, id: string) => void;
};

/** The trip on a real city's map, or drawn on the plan of a made-up network. */
export function TripStage(props: StageProps) {
  const { plan, trip, analysis } = props;
  if (citySlug(plan.dataset)) return <CityStage {...props} />;
  const { origins, destinations } = plan.network;
  return (
    <NetworkDiagram
      network={plan.network}
      selected={analysis?.recommended_repair_ids ?? NO_REPAIRS}
      synthetic={plan.synthetic}
      className="min-h-80 bg-abyss/40"
      trip={{
        start: origins.find(({ id }) => id === trip.origin)?.node_id,
        end: destinations.find(({ id }) => id === trip.destination)?.node_id,
        before: analysis?.current.node_ids ?? [],
        after: analysis?.after_repairs.node_ids ?? [],
      }}
    />
  );
}

function CityStage({ plan, trip, analysis, active, onPick }: StageProps) {
  const { network, saved } = plan;
  const slug = citySlug(plan.dataset)!;
  const listed = useMemo(() => {
    const { start, end } = listedStops(network, tripEnds({ network, saved }));
    return { start: start.map(({ stop }) => stop), end: end.map(({ stop }) => stop) };
  }, [network, saved]);
  const stops = useMemo(
    () => ({
      start: listed.start.find(({ id }) => id === trip.origin),
      end: listed.end.find(({ id }) => id === trip.destination),
    }),
    [listed, trip],
  );
  const { data: routes, error } = useLoaded<PlanRoutes | null>(
    analysis ? JSON.stringify([trip, analysis.profile_id, analysis.budget]) : "none",
    (signal) => (analysis ? streetLines(slug, analysis, stops, signal) : Promise.resolve(null)),
  );
  return (
    <PlanMap
      network={network}
      chosenIds={analysis?.recommended_repair_ids ?? NO_REPAIRS}
      stops={stops}
      routes={routes ?? null}
      center={findCity(slug)!.center}
      isFramedOnTrip
      pickLabel={STOP_LABELS[active]}
      onPick={(point) => {
        const stop = nearestStop(listed[active], point);
        if (stop) onPick(active, stop.id);
      }}
    >
      {error ? (
        <p
          role="status"
          className="af-glass absolute inset-x-3 top-18 z-20 rounded-card px-4 py-3 text-small text-ink"
        >
          The route line did not load. The results below are complete.
        </p>
      ) : null}
    </PlanMap>
  );
}

/** The streets each route follows. A route the check did not find is not drawn either. */
async function streetLines(
  slug: string,
  analysis: RouteAnalysis,
  { start, end }: { readonly start?: Stop; readonly end?: Stop },
  signal: AbortSignal,
): Promise<PlanRoutes | null> {
  if (!start || !end) return null;
  const dataset = `city:${slug}` as const;
  const { profile_id: profile, budget, snapshot_id: snapshotId } = analysis;
  const street = analysis.saved_at
    ? await fetchSavedStreetRoute(dataset, {
        start: analysis.origin_id,
        end: analysis.destination_id,
        profile,
        budget,
      })
    : await fetchStreetRoute({ dataset, start, end, profile, budget, snapshotId }, signal);
  const line = (found: RouteAnalysis["current"], drawn: StreetRouteOutcome) =>
    found.status === "no_route" ? null : drawn.geometry;
  return {
    before: line(analysis.current, street.current),
    after: line(analysis.after_repairs, street.after_repairs),
  };
}
