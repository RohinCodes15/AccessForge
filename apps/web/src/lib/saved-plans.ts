// Reads the plans services/api/scripts/export_saved_plans.py worked out ahead of time, for when no
// city database is online. Same engine and same modeled estimates as the live service; the file
// only shortens the ids and stores repeated tables once.
import type { Position } from "geojson";
import { DOLLAR_STEP, MAX_DOLLARS } from "./city-planning";
import { WHEELCHAIR_PROFILE } from "./places-reconnected";
import type {
  CityDataset,
  Dataset,
  Explanation,
  MethodPlan,
  Network,
  Plan,
  SavedNote,
  WheelchairImpact,
} from "./planning-api";
import type {
  RouteAnalysis,
  RouteBarrier,
  RouteOutcome,
  RouteQuery,
  RouteReason,
  RouteStatus,
  StreetRouteAnalysis,
  StreetRouteOutcome,
} from "./routing-api";

type SavedReason = readonly [
  loss: number,
  profiles: readonly string[],
  categories: readonly string[],
  partners: readonly number[],
];
type SavedStep = {
  readonly cost: number;
  readonly repairs: readonly number[];
  readonly access: number;
  readonly gain: number;
  readonly gain_by_profile: Readonly<Record<string, number>>;
  readonly gain_by_group: Readonly<Record<string, number>>;
  readonly is_proven: boolean;
  readonly reasons: readonly SavedReason[];
  readonly wheelchair_impact?: WheelchairImpact;
};
type SavedOutcome = readonly [
  status: RouteStatus,
  reason: RouteReason | null,
  generalizedCost: number | null,
  distance: number | null,
  /** Edge index plus one; negative where the edge is walked from its end to its start. */
  steps: readonly number[],
  onRoute: readonly number[],
  avoided: readonly number[],
];
type SavedComparison = {
  readonly threshold_m: number | null;
  readonly affecting: readonly number[];
  readonly current: number;
  /** The route after each plan, in the order of `plans`. */
  readonly after: readonly number[];
};
type SavedTrip = {
  readonly start: string;
  readonly end: number;
  readonly profile: string;
  /** At any distance, for the planner's map; then within the profile's own limit. */
  readonly street: SavedComparison;
  readonly reach: SavedComparison;
  readonly routes: readonly SavedOutcome[];
  readonly limitations: readonly string[];
};
export type SavedPlans = {
  readonly dataset: Dataset;
  readonly computed_at: string;
  readonly engine_version: string;
  readonly snapshot_id: string;
  readonly access_before: number;
  readonly cost_perturbation_fraction: number;
  readonly network: {
    readonly nodes: readonly (readonly [x: number, y: number, lng: number, lat: number])[];
    readonly edges: readonly (readonly [from: number, to: number, meters: number])[];
    readonly barriers: readonly (readonly [
      edge: number | null,
      node: number | null,
      type: string,
      severity: number,
    ])[];
    readonly repairs: readonly (readonly [
      barriers: readonly number[],
      cost: number,
      low: number,
      high: number,
      /** Indexes into `cost_sources`. */
      sources: readonly number[],
    ])[];
    readonly cost_sources: readonly { tier: string; name: string; url: string }[];
    readonly origins: readonly (readonly [
      id: string,
      node: number,
      weight: number,
      group: string,
    ])[];
    readonly destinations: readonly (readonly [
      node: number,
      category: string,
      weight: number,
      name: string | null,
    ])[];
    readonly profiles: Network["profiles"];
  };
  /** Cheapest first; the first one repairs nothing. */
  readonly plans: readonly SavedStep[];
  readonly trips: readonly SavedTrip[];
  readonly shapes: Readonly<Record<string, readonly Position[]>>;
};

/** The export also covers the Fremont pilot, which is the same network under an older name. */
const FILES: Readonly<Record<string, string>> = {
  fremont_pilot: "fremont",
  "city:fremont": "fremont",
  "city:dc": "dc",
  "city:seattle": "seattle",
};
const NOT_SAVED = "This trip was not worked out in advance. Choose one of the listed places.";

const nodeId = (index: number) => `n${index}`;
const edgeId = (index: number) => `e${index}`;
const barrierId = (index: number) => `b${index}`;
const repairId = (index: number) => `r${index}`;
const destinationId = (index: number) => `d${index}`;

const files = new Map<string, Promise<SavedPlans>>();

/** Fetched once and kept while the page is open. */
export function loadSavedPlans(dataset: Dataset | CityDataset): Promise<SavedPlans> {
  const name = FILES[dataset];
  if (!name) return Promise.reject(new Error(`No plans are saved for ${dataset}.`));
  const known = files.get(name);
  if (known) return known;
  const loading = fetch(`/plans/${name}.json`).then((response) => {
    if (!response.ok) throw new Error(`The saved plans answered ${response.status}.`);
    return response.json() as Promise<SavedPlans>;
  });
  // A failed download must not stop the next attempt.
  loading.catch(() => files.delete(name));
  files.set(name, loading);
  return loading;
}

const networks = new WeakMap<SavedPlans, Network>();

/** One network object per file, so the page can tell that two plans share it. */
function savedNetwork(saved: SavedPlans): Network {
  const known = networks.get(saved);
  if (known) return known;
  const { nodes, edges, barriers, repairs, cost_sources, origins, destinations, profiles } =
    saved.network;
  const network: Network = {
    nodes: nodes.map(([x_m, y_m, lng, lat], index) => ({ id: nodeId(index), x_m, y_m, lng, lat })),
    edges: edges.map(([from, to, length_m], index) => ({
      id: edgeId(index),
      u: nodeId(from),
      v: nodeId(to),
      length_m,
    })),
    barriers: barriers.map(([edge, node, type, severity], index) => ({
      id: barrierId(index),
      edge_id: edge === null ? null : edgeId(edge),
      node_id: node === null ? null : nodeId(node),
      type,
      severity,
    })),
    repairs: repairs.map(([fixes, cost, cost_low, cost_high, sources], index) => ({
      id: repairId(index),
      barrier_ids: fixes.map(barrierId),
      cost,
      cost_low,
      cost_high,
      cost_sources: sources.map((source) => cost_sources[source]!),
    })),
    origins: origins.map(([id, node, weight, group]) => ({
      id,
      node_id: nodeId(node),
      weight,
      group,
    })),
    destinations: destinations.map(([node, category, weight, name], index) => ({
      id: destinationId(index),
      node_id: nodeId(node),
      category,
      weight,
      name,
    })),
    profiles,
  };
  networks.set(saved, network);
  return network;
}

/** The dearest plan the budget pays for; plans are stored cheapest first. */
const stepAt = (saved: SavedPlans, budget: number) =>
  Math.max(
    0,
    saved.plans.findLastIndex(({ cost }) => cost <= budget),
  );

function explanations(saved: SavedPlans, budget: number): readonly Explanation[] {
  const { repairs, reasons } = saved.plans[stepAt(saved, budget)]!;
  const swing = saved.cost_perturbation_fraction;
  // Dearer or cheaper repairs are the same as a smaller or larger budget.
  const others = [budget / (1 + swing), budget / (1 - swing)].map(
    (other) => saved.plans[stepAt(saved, other)]!.repairs,
  );
  return repairs.map((repair, index) => {
    const [loss, profiles, categories, partners] = reasons[index]!;
    return {
      repair_id: repairId(repair),
      marginal_delta_a: loss,
      profiles_benefiting: profiles,
      destination_categories: categories,
      complementary_repair_ids: partners.map(repairId),
      stable_under_cost_perturbation: others.every((chosen) => chosen.includes(repair)),
    };
  });
}

/** The trip the opening budget shortens most; among equals one that it opens, then the longest. */
function showcaseTrip(saved: SavedPlans): SavedNote["trip"] {
  const step = stepAt(saved, MAX_DOLLARS);
  const ranked = saved.trips
    .filter(({ profile }) => profile === WHEELCHAIR_PROFILE)
    .map(({ start, end, street, routes }) => {
      const [before, , , metersBefore] = routes[street.current]!;
      const [after, , , metersAfter] = routes[street.after[step]!]!;
      return {
        trip: { origin: start, destination: destinationId(end) },
        shortened: Math.round((metersBefore ?? 0) - (metersAfter ?? 0)),
        opened: Number(before !== "accessible" && after === "accessible"),
        meters: metersAfter ?? 0,
      };
    })
    .sort((a, b) => b.shortened - a.shortened || b.opened - a.opened || b.meters - a.meters);
  return ranked[0]!.trip;
}

function savedNote(saved: SavedPlans): SavedNote {
  const dearest = saved.plans.at(-1)!.cost;
  return {
    computed_at: saved.computed_at,
    largest_budget: Math.max(MAX_DOLLARS, Math.ceil(dearest / DOLLAR_STEP) * DOLLAR_STEP),
    steps: saved.plans.slice(1).map(({ cost, repairs }) => ({ cost, repairs: repairs.length })),
    trip: showcaseTrip(saved),
    origin_ids: [...new Set(saved.trips.map(({ start }) => start))],
    destination_ids: [...new Set(saved.trips.map(({ end }) => destinationId(end)))],
  };
}

/** The saved answer to a planning request, in the live service's own shape. */
export function savedPlan(saved: SavedPlans, budget: number): Plan {
  const step = saved.plans[stepAt(saved, budget)]!;
  const network = savedNetwork(saved);
  const plan: MethodPlan = {
    // Only a plan checked against every other affordable one may be called the best combination.
    method: step.is_proven ? "exhaustive" : "B3",
    selected_repair_ids: step.repairs.map(repairId),
    total_cost: step.cost,
    accessibility_after: step.access,
    delta_a: step.gain,
    delta_a_by_profile: step.gain_by_profile,
    delta_a_by_group: step.gain_by_group,
    optimality_proven: step.is_proven,
    explanations: explanations(saved, budget),
    wheelchair_impact: step.wheelchair_impact,
  };
  return {
    currency: "USD",
    equity_weighting: true,
    snapshot_id: saved.snapshot_id,
    dataset: saved.dataset,
    synthetic: false,
    budget,
    total_repair_cost: network.repairs.reduce((sum, { cost }) => sum + cost, 0),
    accessibility_before: saved.access_before,
    cost_perturbation_fraction: saved.cost_perturbation_fraction,
    engine_version: saved.engine_version,
    network,
    plans: [plan],
    saved: savedNote(saved),
  };
}

function findTrip(saved: SavedPlans, start: string, end: string, profile: string): SavedTrip {
  const trip = saved.trips.find(
    (item) => item.start === start && destinationId(item.end) === end && item.profile === profile,
  );
  if (!trip) throw new Error(NOT_SAVED);
  return trip;
}

function routeBarrier(saved: SavedPlans, trip: SavedTrip, index: number): RouteBarrier {
  const barrier = savedNetwork(saved).barriers[index]!;
  const profile = saved.network.profiles.find(({ id }) => id === trip.profile);
  return {
    ...barrier,
    // The exporter refuses a city where anyone has confirmed a barrier.
    verified: false,
    blocks_profile: profile?.impassable_types.includes(barrier.type) ?? false,
  };
}

function routeOutcome(saved: SavedPlans, trip: SavedTrip, index: number): RouteOutcome {
  const [status, reason, generalized_cost, distance_m, steps, onRoute] = trip.routes[index]!;
  const ends = steps.map((step) => {
    const [from, to] = saved.network.edges[Math.abs(step) - 1]!;
    return step > 0 ? ([from, to] as const) : ([to, from] as const);
  });
  return {
    status,
    reason,
    generalized_cost,
    distance_m,
    node_ids: [...ends.slice(0, 1).map(([from]) => from), ...ends.map(([, to]) => to)].map(nodeId),
    edge_ids: steps.map((step) => edgeId(Math.abs(step) - 1)),
    barriers_on_route: onRoute.map((barrier) => routeBarrier(saved, trip, barrier)),
  };
}

function streetOutcome(saved: SavedPlans, trip: SavedTrip, index: number): StreetRouteOutcome {
  const [, , , , steps, , avoided] = trip.routes[index]!;
  const lines = steps.map((step) => {
    const line = saved.shapes[Math.abs(step) - 1]!;
    return step > 0 ? [...line] : line.toReversed();
  });
  return {
    ...routeOutcome(saved, trip, index),
    geometry: lines.length ? { type: "MultiLineString", coordinates: lines } : null,
    barriers_avoided: avoided.map((barrier) => routeBarrier(saved, trip, barrier)),
  };
}

/** The saved route between a listed home and a listed place, before and after the plan. */
export function savedStreetRoute(
  saved: SavedPlans,
  { start, end, profile, budget }: SavedStreetQuery,
): StreetRouteAnalysis {
  const trip = findTrip(saved, start, end, profile);
  const step = stepAt(saved, budget);
  const network = savedNetwork(saved);
  const at = (places: Network["origins"] | Network["destinations"], id: string) => {
    const place = places.find((item) => item.id === id)!;
    const node = network.nodes.find((item) => item.id === place.node_id)!;
    return {
      node_id: node.id,
      coordinates: [node.lng!, node.lat!] as const,
      // Listed places already stand on a street corner of the network.
      snap_distance_m: 0,
    };
  };
  return {
    snapshot_id: saved.snapshot_id,
    origin: at(network.origins, start),
    destination: at(network.destinations, end),
    recommended_repair_ids: saved.plans[step]!.repairs.map(repairId),
    current: streetOutcome(saved, trip, trip.street.current),
    after_repairs: streetOutcome(saved, trip, trip.street.after[step]!),
  };
}
type SavedStreetQuery = {
  readonly start: string;
  readonly end: string;
  readonly profile: string;
  readonly budget: number;
};

/** The saved answer to a route check within the profile's own walking limit. */
export function savedRouteAnalysis(saved: SavedPlans, query: RouteQuery): RouteAnalysis {
  const trip = findTrip(saved, query.origin, query.destination, query.profile);
  const step = stepAt(saved, query.budget);
  const { repairs, cost } = saved.plans[step]!;
  return {
    dataset: query.dataset,
    synthetic: false,
    budget: query.budget,
    engine_version: saved.engine_version,
    snapshot_id: saved.snapshot_id,
    origin_id: query.origin,
    destination_id: query.destination,
    profile_id: query.profile,
    threshold_m: trip.reach.threshold_m ?? 0,
    recommended_repair_ids: repairs.map(repairId),
    recommended_cost: cost,
    current: routeOutcome(saved, trip, trip.reach.current),
    after_repairs: routeOutcome(saved, trip, trip.reach.after[step]!),
    affecting_barriers: trip.reach.affecting.map((barrier) => routeBarrier(saved, trip, barrier)),
    limitations: trip.limitations,
    saved_at: saved.computed_at,
  };
}
