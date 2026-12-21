import type { LngLat } from "./barriers";
import { recommended, type MethodPlan, type Network, type Plan } from "./planning-api";
import type { RouteImpact } from "./routing-api";
import costs from "./repair-costs.json"; // Copy of data/costs/repair_costs.json; a test compares them.

/** Most the slider offers: a little over two typical curb ramps, the service's largest plan. */
export const MAX_DOLLARS = 10_000;
export const DOLLAR_STEP = 250;

export type CostRange = { readonly low: number; readonly typical: number; readonly high: number };
export type Trip = { readonly origin: string; readonly destination: string };

// Barrier types the cost table covers. The others have no sourced price, so none is made up.
const COST_ITEMS: Readonly<Record<string, CostRange>> = {
  missing_curb_ramp: costs.items.curb_ramp,
  surface_problem: costs.items.sidewalk_panel,
};

const DOLLARS = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 0,
});
export const formatDollars = (value: number): string => DOLLARS.format(value);

/** Benchmark cost of a set of repairs, or null when any barrier has no sourced price. */
export function repairsCost(network: Network, repairIds: readonly string[]): CostRange | null {
  const barrierIds = repairIds.flatMap(
    (id) => network.repairs.find((repair) => repair.id === id)?.barrier_ids ?? [],
  );
  return barrierIds.reduce<CostRange | null>(
    (sum, barrierId) => {
      const type = network.barriers.find((barrier) => barrier.id === barrierId)?.type;
      const cost = type ? COST_ITEMS[type] : undefined;
      if (!sum || !cost) return null;
      return {
        low: sum.low + cost.low,
        typical: sum.typical + cost.typical,
        high: sum.high + cost.high,
      };
    },
    { low: 0, typical: 0, high: 0 },
  );
}

/** The plan with the most modeled gain whose typical cost fits, or null when none does. */
export function planWithin(plans: readonly Plan[], dollars: number): Plan | null {
  const affordable = plans.filter((plan) => {
    const best = recommended(plan);
    const cost = repairsCost(plan.network, best.selected_repair_ids);
    return best.selected_repair_ids.length > 0 && cost !== null && cost.typical <= dollars;
  });
  return affordable.reduce<Plan | null>(
    (best, plan) => (!best || recommended(plan).delta_a > recommended(best).delta_a ? plan : best),
    null,
  );
}

type Positions = ReadonlyMap<string, LngLat>;

/** Map position of every node that has one; empty when the service sends none. */
export function nodePositions(network: Network): Positions {
  return new Map(
    network.nodes.flatMap(({ id, lng, lat }) =>
      typeof lng === "number" && typeof lat === "number" ? [[id, { lng, lat }] as const] : [],
    ),
  );
}

/** One end of a trip. A listed place has an `id`; a point picked on the map does not. */
export type Stop = LngLat & { readonly id?: string };

/** The listed homes or destinations that have a map position. */
export function placeStops(
  network: Network,
  places: readonly { readonly id: string; readonly node_id: string }[],
): readonly (Stop & { readonly id: string })[] {
  const positions = nodePositions(network);
  return places.flatMap(({ id, node_id }) => {
    const at = positions.get(node_id);
    return at ? [{ ...at, id }] : [];
  });
}

/** Where a repair sits: its barrier's node, or the middle of its barrier's segment. */
export function repairPosition(
  network: Network,
  positions: Positions,
  repairId: string,
): LngLat | null {
  const barrierId = network.repairs.find((repair) => repair.id === repairId)?.barrier_ids[0];
  const barrier = network.barriers.find((item) => item.id === barrierId);
  if (barrier?.node_id) return positions.get(barrier.node_id) ?? null;
  const edge = network.edges.find((item) => item.id === barrier?.edge_id);
  const from = edge && positions.get(edge.u);
  const to = edge && positions.get(edge.v);
  return from && to ? { lng: (from.lng + to.lng) / 2, lat: (from.lat + to.lat) / 2 } : null;
}

/** The trip the plan improves most, or null when the service reports none (large networks). */
export function improvedTrip(plan: MethodPlan, profile: string): Trip | null {
  const gain = (item: RouteImpact) => item.modeled_reach_after - item.modeled_reach_before;
  const [best] = (plan.route_impacts ?? [])
    .filter((item) => item.profile_id === profile && gain(item) > 0)
    .sort((a, b) => gain(b) - gain(a));
  return best ? { origin: best.origin_id, destination: best.destination_id } : null;
}

/**
 * A trip to show when the plan names none: the start and end whose straight line passes closest to
 * the repair, within walking range. Only a starting guess; the route itself comes from the service.
 */
export function tripPast(network: Network, repairId: string | undefined): Trip | null {
  const [firstOrigin] = network.origins;
  const [firstDestination] = network.destinations;
  if (!firstOrigin || !firstDestination) return null;
  const fallback = { origin: firstOrigin.id, destination: firstDestination.id };
  const nodes = new Map(network.nodes.map((node) => [node.id, node]));
  const barrierId = network.repairs.find((repair) => repair.id === repairId)?.barrier_ids[0];
  const barrier = network.barriers.find((item) => item.id === barrierId);
  const edge = network.edges.find((item) => item.id === barrier?.edge_id);
  const repair = nodes.get(barrier?.node_id ?? edge?.u ?? "");
  if (!repair) return fallback;
  const reach = Math.max(...network.profiles.map((profile) => profile.threshold_m));
  const meters = (a: string, b: string) => {
    const [from, to] = [nodes.get(a), nodes.get(b)];
    return from && to ? Math.hypot(from.x_m - to.x_m, from.y_m - to.y_m) : Infinity;
  };
  const trips = network.origins.flatMap((origin) =>
    network.destinations.flatMap((destination) => {
      const direct = meters(origin.node_id, destination.node_id);
      const via = meters(origin.node_id, repair.id) + meters(repair.id, destination.node_id);
      return direct > 0 && via <= reach
        ? [{ origin: origin.id, destination: destination.id, detour: via / direct }]
        : [];
    }),
  );
  const best = trips.reduce<(typeof trips)[number] | null>(
    (closest, trip) => (!closest || trip.detour < closest.detour ? trip : closest),
    null,
  );
  return best ? { origin: best.origin, destination: best.destination } : fallback;
}
