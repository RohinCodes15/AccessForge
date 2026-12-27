import type { RouteAnalysis, RouteBarrier, RouteOutcome } from "@/lib/routing-api";

// One route pulled straight, as a lane to travel along (TripLanes.tsx). Pure, so what the picture
// says can be checked against the service's answer.

export type LaneMark = {
  readonly id: string;
  /** The kind of barrier, as the service names it. */
  readonly type: string;
  /** 0 at the start of the trip, 1 at its end. Marks are spread evenly, in the order they come. */
  readonly at: number;
  readonly kind: "repaired" | "blocking" | "passable";
};

export type Lane = {
  /** This route's length against the longer of the two, 0 to 1. */
  readonly length: number;
  /** How far along the lane the traveler gets, 0 to 1. */
  readonly reach: number;
  readonly end: "arrives" | "unsure" | "blocked" | "out of range";
  readonly marks: readonly LaneMark[];
  /** False where nothing says which of the barriers comes first. */
  readonly isOrdered?: boolean;
};

/** Where a trip that is only too long runs out: past the middle, clearly short of the end. */
const OUT_OF_RANGE_AT = 0.64;

/** Place of a barrier along a route, by the segment or corner it sits on; -1 when it is not on it. */
function orderOn(route: RouteOutcome, barrier: RouteBarrier): number {
  const segment = route.edge_ids.indexOf(barrier.edge_id ?? "");
  // Segment n runs from corner n to corner n + 1.
  return segment === -1 ? route.node_ids.indexOf(barrier.node_id ?? "") : segment + 0.5;
}

function spread(marks: readonly Omit<LaneMark, "at">[]): readonly LaneMark[] {
  return marks.map((mark, index) => ({ ...mark, at: (index + 1) / (marks.length + 1) }));
}

/**
 * The barriers on the direct path in the order they are met. The service lists them in its own
 * order. The repaired route tells the way wherever it runs past all of them.
 */
function inOrder({
  affecting_barriers: barriers,
  after_repairs: way,
}: RouteAnalysis): readonly RouteBarrier[] {
  return hasKnownOrder(barriers, way)
    ? barriers.toSorted((a, b) => orderOn(way, a) - orderOn(way, b))
    : barriers;
}
const hasKnownOrder = (barriers: readonly RouteBarrier[], way: RouteOutcome) =>
  barriers.every((barrier) => orderOn(way, barrier) !== -1);

/** The lane for `current` or `after_repairs`; `repairedIds` are the barriers gone by then. */
export function tripLane(
  analysis: RouteAnalysis,
  route: RouteOutcome,
  repairedIds: ReadonlySet<string>,
): Lane {
  const longest = Math.max(
    analysis.current.distance_m ?? 0,
    analysis.after_repairs.distance_m ?? 0,
  );
  if (route.status !== "no_route") {
    const repaired = analysis.affecting_barriers.filter(
      (barrier) => repairedIds.has(barrier.id) && orderOn(route, barrier) !== -1,
    );
    const marks = [
      ...repaired.map((barrier) => ({ barrier, kind: "repaired" as const })),
      ...route.barriers_on_route.map((barrier) => ({
        barrier,
        kind: barrier.blocks_profile ? ("blocking" as const) : ("passable" as const),
      })),
    ].sort((a, b) => orderOn(route, a.barrier) - orderOn(route, b.barrier));
    return {
      length: route.distance_m && longest ? route.distance_m / longest : 1,
      reach: 1,
      end: route.status === "accessible" ? "arrives" : "unsure",
      marks: spread(
        marks.map(({ barrier, kind }) => ({ id: barrier.id, type: barrier.type, kind })),
      ),
    };
  }
  if (route.reason !== "barrier")
    return { length: 1, reach: OUT_OF_RANGE_AT, end: "out of range", marks: [] };
  // No route: show the direct path, up to the first barrier that still stops this traveler.
  const marks = spread(
    inOrder(analysis).map((barrier) => ({
      id: barrier.id,
      type: barrier.type,
      kind: repairedIds.has(barrier.id)
        ? ("repaired" as const)
        : barrier.blocks_profile
          ? ("blocking" as const)
          : ("passable" as const),
    })),
  );
  const stop = marks.find((mark) => mark.kind === "blocking");
  return {
    length: 1,
    reach: stop?.at ?? OUT_OF_RANGE_AT,
    end: "blocked",
    marks,
    isOrdered: hasKnownOrder(analysis.affecting_barriers, analysis.after_repairs),
  };
}
