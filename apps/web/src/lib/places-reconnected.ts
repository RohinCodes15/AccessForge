import type { Network } from "./planning-api";

/** Barriers in the model only stop wheelchair users, so theirs is the reach that can change. */
export const WHEELCHAIR_PROFILE = "wheelchair";

/** Where each street corner leads, corners numbered in the order of the network's nodes. */
type Links = readonly (readonly (readonly [to: number, meters: number])[])[];

/**
 * The walking distance from `start` to every corner within `limit` meters; infinite elsewhere.
 * shortcut: a plain queue instead of a heap, fine for a few thousand nodes; use a heap beyond that.
 */
function distancesFrom(links: Links, start: number, limit: number): Float64Array {
  const distances = new Float64Array(links.length).fill(Infinity);
  distances[start] = 0;
  const queue = [start];
  for (let index = 0; index < queue.length; index += 1) {
    const corner = queue[index]!;
    const walked = distances[corner]!;
    for (const [to, meters] of links[corner]!) {
      const total = walked + meters;
      if (total > limit || total >= distances[to]!) continue;
      distances[to] = total;
      queue.push(to);
    }
  }
  return distances;
}

/** For each listed home, the listed places it can reach by wheelchair with these repairs. */
function placesInReach(
  network: Network,
  repairIds: readonly string[],
): readonly ReadonlySet<string>[] {
  const profile = network.profiles.find(({ id }) => id === WHEELCHAIR_PROFILE);
  if (!profile) return [];
  const repaired = new Set(
    network.repairs
      .filter(({ id }) => repairIds.includes(id))
      .flatMap(({ barrier_ids }) => barrier_ids),
  );
  const standing = network.barriers.filter(
    ({ id, type }) => profile.impassable_types.includes(type) && !repaired.has(id),
  );
  const closedEdges = new Set(standing.map(({ edge_id }) => edge_id));
  const closedNodes = new Set(standing.map(({ node_id }) => node_id));
  // A corner that a barrier closes gets no number, so nothing starts, passes or ends there.
  const corners = new Map(
    network.nodes.flatMap(({ id }, index) => (closedNodes.has(id) ? [] : [[id, index] as const])),
  );
  const links: [number, number][][] = network.nodes.map(() => []);
  network.edges.forEach(({ id, u, v, length_m: meters }) => {
    const [from, to] = [corners.get(u), corners.get(v)];
    if (closedEdges.has(id) || from === undefined || to === undefined) return;
    links[from]!.push([to, meters]);
    links[to]!.push([from, meters]);
  });
  const places = network.destinations.flatMap(({ id, node_id }) => {
    const corner = corners.get(node_id);
    return corner === undefined ? [] : [{ id, corner }];
  });
  return network.origins.map(({ node_id }) => {
    const home = corners.get(node_id);
    if (home === undefined) return new Set();
    const distances = distancesFrom(links, home, profile.threshold_m);
    return new Set(
      places.filter(({ corner }) => distances[corner]! < Infinity).map(({ id }) => id),
    );
  });
}

type Answers = Map<string, readonly string[]>;
const answersFor = new WeakMap<Network, Answers>();
const reachTodayFor = new WeakMap<Network, readonly ReadonlySet<string>[]>();

/**
 * Listed places that at least one listed home can reach by wheelchair with these repairs and
 * could not reach without them, by the planning engine's own rule: walking distance along streets
 * that no recorded barrier blocks, up to the profile's limit. Modeled, never an observed count.
 * Remembered per network, because the budget slider asks for the same plans again and again.
 */
export function placesReconnected(
  network: Network,
  repairIds: readonly string[],
): readonly string[] {
  if (!repairIds.length) return [];
  const answers = answersFor.get(network) ?? new Map<string, readonly string[]>();
  answersFor.set(network, answers);
  const key = [...repairIds].sort().join();
  const known = answers.get(key);
  if (known) return known;
  const today = reachTodayFor.get(network) ?? placesInReach(network, []);
  reachTodayFor.set(network, today);
  const repaired = placesInReach(network, repairIds);
  const places = network.destinations
    .map(({ id }) => id)
    .filter((place) =>
      repaired.some((reach, home) => reach.has(place) && !today[home]!.has(place)),
    );
  answers.set(key, places);
  return places;
}
