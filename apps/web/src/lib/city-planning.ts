import type { LngLat } from "./barriers";
import type { MethodPlan, Network } from "./planning-api";
import type { RouteImpact } from "./routing-api";

/** Most the slider offers: the largest budget the service plans in advance. */
export const MAX_DOLLARS = 10_000;
export const DOLLAR_STEP = 250;

export type CostRange = { readonly low: number; readonly typical: number; readonly high: number };
export type Trip = { readonly origin: string; readonly destination: string };

const DOLLARS = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 0,
});
export const formatDollars = (value: number): string => DOLLARS.format(value);

/** Modeled USD cost of a set of repairs, as priced by the planning service. */
export function repairsCost(network: Network, repairIds: readonly string[]): CostRange {
  const repairs = network.repairs.filter(({ id }) => repairIds.includes(id));
  const total = (cost: (repair: Network["repairs"][number]) => number) =>
    repairs.reduce((sum, repair) => sum + cost(repair), 0);
  return {
    low: total((repair) => repair.cost_low ?? repair.cost),
    typical: total((repair) => repair.cost),
    high: total((repair) => repair.cost_high ?? repair.cost),
  };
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
