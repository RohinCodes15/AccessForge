import type { Network } from "./planning-api";

/** Barriers in the model only stop wheelchair users, so theirs is the reach that can change. */
export const WHEELCHAIR_PROFILE = "wheelchair";

type Links = ReadonlyMap<string, readonly { readonly to: string; readonly meters: number }[]>;

/** The network someone with these impassable barrier types can use, given which are repaired. */
function openLinks(
  network: Network,
  impassable: readonly string[],
  repaired: ReadonlySet<string>,
): Links {
  const standing = network.barriers.filter(
    ({ id, type }) => impassable.includes(type) && !repaired.has(id),
  );
  const closedNodes = new Set(standing.map(({ node_id }) => node_id));
  const closedEdges = new Set(standing.map(({ edge_id }) => edge_id));
  const links = new Map<string, { to: string; meters: number }[]>(
    network.nodes.filter(({ id }) => !closedNodes.has(id)).map(({ id }) => [id, []]),
  );
  network.edges.forEach(({ id, u, v, length_m: meters }) => {
    if (closedEdges.has(id) || !links.has(u) || !links.has(v)) return;
    links.get(u)!.push({ to: v, meters });
    links.get(v)!.push({ to: u, meters });
  });
  return links;
}

/**
 * Every node within `limit` meters of `start`.
 * shortcut: a plain queue instead of a heap, fine for a few thousand nodes; use a heap beyond that.
 */
function within(links: Links, start: string, limit: number): ReadonlySet<string> {
  if (!links.has(start)) return new Set();
  const distances = new Map([[start, 0]]);
  const queue = [start];
  for (let index = 0; index < queue.length; index += 1) {
    const node = queue[index]!;
    const walked = distances.get(node)!;
    for (const { to, meters } of links.get(node)!) {
      const total = walked + meters;
      if (total > limit || total >= (distances.get(to) ?? Infinity)) continue;
      distances.set(to, total);
      queue.push(to);
    }
  }
  return new Set(distances.keys());
}

/**
 * Listed places that at least one listed home can reach by wheelchair with these repairs and
 * could not reach without them, by the planning engine's own rule: walking distance along streets
 * that no recorded barrier blocks, up to the profile's limit. Modeled, never an observed count.
 */
export function placesReconnected(
  network: Network,
  repairIds: readonly string[],
): readonly string[] {
  const profile = network.profiles.find(({ id }) => id === WHEELCHAIR_PROFILE);
  if (!profile || !repairIds.length) return [];
  const repaired = new Set(
    network.repairs
      .filter(({ id }) => repairIds.includes(id))
      .flatMap(({ barrier_ids }) => barrier_ids),
  );
  const before = openLinks(network, profile.impassable_types, new Set());
  const after = openLinks(network, profile.impassable_types, repaired);
  const homes = network.origins.map(({ node_id }) => node_id);
  return network.destinations
    .filter(({ node_id: place }) => {
      const reachedBefore = within(before, place, profile.threshold_m);
      const reachedAfter = within(after, place, profile.threshold_m);
      return homes.some((home) => reachedAfter.has(home) && !reachedBefore.has(home));
    })
    .map(({ id }) => id);
}
