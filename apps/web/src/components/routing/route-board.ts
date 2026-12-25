import { project } from "@/components/home/iso";
import type { Network } from "@/lib/planning-api";
import type { RouteAnalysis, RouteBarrier } from "@/lib/routing-api";

// A checked trip laid out on a square of street, north at the top left. Pure numbers, shared by
// the 3D scene, the flat drawing that stands in for it, and the markers over both.

/** The board reaches this far from its middle, each way. */
export const HALF = 100;
const FIT = 74;
/** The part of the picture plane that `project` fills with the board and what stands on it. */
export const FRAME = { left: -182, top: -138, width: 364, height: 252 } as const;
const MARKER_HEIGHT = 30;
const PIN_HEIGHT = 40;
/** Markers this far apart in the drawing stay apart under a finger on a small phone. */
const MARKER_GAP = 34;

export type Point = readonly [x: number, y: number];
export type RouteView = "before" | "after";
export type BoardBarrier = {
  readonly id: string;
  readonly at: Point;
  /** Which way the street runs there, in radians from x to y. */
  readonly angle: number;
  readonly isRepaired: boolean;
};
export type RouteBoard = {
  readonly streets: readonly (readonly [Point, Point])[];
  readonly paths: Readonly<Record<RouteView, readonly Point[] | null>>;
  readonly barriers: readonly BoardBarrier[];
  readonly ends: readonly [start: Point, end: Point];
};

/** What stands in this traveler's way today, and what is on either route. Each barrier once. */
export function routeBarriers({
  affecting_barriers,
  current,
  after_repairs,
}: RouteAnalysis): readonly RouteBarrier[] {
  const all = [
    ...affecting_barriers.filter((barrier) => barrier.blocks_profile),
    ...current.barriers_on_route,
    ...after_repairs.barriers_on_route,
  ];
  return [...new Map(all.map((barrier) => [barrier.id, barrier])).values()];
}

/** The recommended repair of a barrier, if the model returned one. */
export const repairOf = (
  { recommended_repair_ids }: RouteAnalysis,
  network: Network,
  barrierId: string,
) =>
  network.repairs.find(
    ({ id, barrier_ids }) => recommended_repair_ids.includes(id) && barrier_ids.includes(barrierId),
  );

const pairs = <T>(items: readonly T[]) =>
  items.slice(1).map((item, index) => [items[index]!, item] as const);

/** Lays the trip out. Null when the model found no route at all, so there is nothing to draw. */
export function routeBoard(analysis: RouteAnalysis, network: Network): RouteBoard | null {
  const nodes = new Map(network.nodes.map((node) => [node.id, node]));
  const edges = new Map(network.edges.map((edge) => [edge.id, edge]));
  const known = (ids: readonly string[]) =>
    ids.length > 1 && ids.every((id) => nodes.has(id)) ? ids : null;
  const before = known(analysis.current.node_ids);
  const after = known(analysis.after_repairs.node_ids);
  const longest = after ?? before;
  if (!longest) return null;

  const listed = routeBarriers(analysis);
  const blocked = listed.flatMap(({ edge_id }) => {
    const edge = edge_id ? edges.get(edge_id) : undefined;
    return edge && nodes.has(edge.u) && nodes.has(edge.v) ? [[edge.u, edge.v] as const] : [];
  });
  const steps = [...pairs(before ?? []), ...pairs(after ?? []), ...blocked];
  const streets = [...new Map(steps.map((step) => [step.toSorted().join(" "), step])).values()];

  const used = [...new Set([...streets.flat(), ...longest])].map((id) => nodes.get(id)!);
  const [xs, ys] = [used.map(({ x_m }) => x_m), used.map(({ y_m }) => y_m)];
  const middleOf = (values: readonly number[]) => (Math.min(...values) + Math.max(...values)) / 2;
  const spanOf = (values: readonly number[]) => Math.max(...values) - Math.min(...values);
  const [middleX, middleY] = [middleOf(xs), middleOf(ys)];
  const scale = (FIT * 2) / Math.max(1, spanOf(xs), spanOf(ys));
  const at = (id: string): Point => {
    const { x_m, y_m } = nodes.get(id)!;
    return [(x_m - middleX) * scale, (middleY - y_m) * scale];
  };

  const barriers = listed.flatMap((barrier): readonly BoardBarrier[] => {
    const isRepaired = Boolean(repairOf(analysis, network, barrier.id));
    const edge = barrier.edge_id ? edges.get(barrier.edge_id) : undefined;
    if (edge && nodes.has(edge.u) && nodes.has(edge.v)) {
      const [from, to] = [at(edge.u), at(edge.v)];
      const mates = listed.filter(({ edge_id }) => edge_id === barrier.edge_id);
      const share = (mates.indexOf(barrier) + 1) / (mates.length + 1);
      return [
        {
          id: barrier.id,
          at: [from[0] + (to[0] - from[0]) * share, from[1] + (to[1] - from[1]) * share],
          angle: Math.atan2(to[1] - from[1], to[0] - from[0]),
          isRepaired,
        },
      ];
    }
    if (!barrier.node_id || !nodes.has(barrier.node_id)) return [];
    return [{ id: barrier.id, at: at(barrier.node_id), angle: 0, isRepaired }];
  });
  return {
    streets: streets.map(([from, to]) => [at(from), at(to)]),
    paths: { before: before?.map(at) ?? null, after: after?.map(at) ?? null },
    barriers,
    ends: [at(longest[0]!), at(longest.at(-1)!)],
  };
}

export type Place = { readonly left: string; readonly top: string };

const toCss = ([across, down]: Point): Place => ({
  left: `${((across - FRAME.left) / FRAME.width) * 100}%`,
  top: `${((down - FRAME.top) / FRAME.height) * 100}%`,
});
const pinAt = ([x, y]: Point): Point => project(x, y, PIN_HEIGHT);

export const pinPlace = (end: Point) => toCss(pinAt(end));

const TRIES = [0, 0.5, -0.5, 1, -1, 1.5, -1.5, 2, -2, 3, -3, 4, -4];

export type BoardMarker = {
  readonly place: Place;
  /** From the marker down to its barrier, in the units of the picture. */
  readonly stem: readonly [from: Point, to: Point];
};

/** The markers over the barriers. One that would cover another, or a pin, moves aside. */
export function boardMarkers({ barriers, ends }: RouteBoard): ReadonlyMap<string, BoardMarker> {
  const kept = barriers.reduce<
    readonly { readonly id: string; readonly at: Point; readonly foot: Point }[]
  >((done, { id, at }) => {
    const [across, down] = project(...at, MARKER_HEIGHT);
    const taken = [...ends.map(pinAt), ...done.map((marker) => marker.at)];
    const free = TRIES.map((step): Point => [across + step * MARKER_GAP, down]).find((spot) =>
      taken.every(([x, y]) => Math.hypot(x - spot[0], y - spot[1]) >= MARKER_GAP),
    );
    return [...done, { id, at: free ?? [across, down], foot: project(...at) }];
  }, []);
  return new Map(kept.map(({ id, at, foot }) => [id, { place: toCss(at), stem: [at, foot] }]));
}
