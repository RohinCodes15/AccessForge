import { clamp } from "@/components/home/block-story";
import { CURB } from "@/components/home/story-path";
import type { Lane, LaneMark } from "@/components/routing/trip-lane";

// Where things are on the street of a ride, measured along the way from its start. Pure numbers,
// shared by the models, the ride itself and its tests. The street is made up: the barriers come in
// the order of the trip, at even distances.

/** What a barrier looks like on the street. */
export type RideLook = "curb" | "surface" | "obstruction" | "gap" | "slope" | "aside";
export type RideStop = Pick<LaneMark, "id" | "kind"> & {
  readonly look: RideLook;
  /** Where the barrier begins. */
  readonly along: number;
};

const APART = 190;
/** The street that has to be crossed before a curb without a ramp. */
export const CROSSING = 62;
/** How far a ramp reaches into the sidewalk on either side of it. */
export const RAMP_RUN = 20;
export const GAP_LENGTH = 74;
export const SLOPE = { up: 58, top: 30, down: 58, steep: 15, gentle: 4 } as const;
/** The door at the end stands this far behind the last of the sidewalk. */
const DOORSTEP = 26;
/** How far in front of each barrier the traveler comes to rest. */
const CLEAR: Readonly<Record<RideLook, number>> = {
  curb: 15,
  surface: 16,
  obstruction: 18,
  gap: 14,
  slope: 14,
  aside: 0,
};

const LOOKS: Readonly<Record<string, RideLook>> = {
  missing_curb_ramp: "curb",
  step: "curb",
  steps: "curb",
  surface_problem: "surface",
  rough: "surface",
  obstruction: "obstruction",
  no_sidewalk: "gap",
  steep_slope: "slope",
};
/** Something that stops this traveler stands in the way. Anything else stands beside it. */
export const lookOf = ({ kind, type }: Pick<LaneMark, "kind" | "type">): RideLook =>
  kind === "passable" ? "aside" : (LOOKS[type] ?? "obstruction");

export const rideLength = (marks: readonly unknown[]) => (Math.max(1, marks.length) + 1) * APART;

export const rideStops = (marks: readonly LaneMark[]): readonly RideStop[] =>
  marks.map((mark, index) => ({
    id: mark.id,
    kind: mark.kind,
    look: lookOf(mark),
    along: (index + 1) * APART,
  }));

/** The barrier that ends the ride: the first one this traveler cannot count on getting past. */
export function stoppedBy({ end, marks }: Lane): LaneMark | undefined {
  if (end !== "blocked" && end !== "unsure") return undefined;
  const open = marks.filter(({ kind }) => kind !== "repaired");
  return open.find(({ kind }) => kind === "blocking") ?? (end === "unsure" ? open[0] : undefined);
}

/** How far along the street this ride gets. */
export function rideEnd(lane: Lane): number {
  const length = rideLength(lane.marks);
  const last = stoppedBy(lane);
  const stop = last && rideStops(lane.marks).find(({ id }) => id === last.id);
  if (stop) return stop.along - CLEAR[stop.look];
  return lane.reach < 1 ? length * lane.reach : length - DOORSTEP;
}

const ease = (share: number) => share * share * (3 - 2 * share);

/** How high the way is over the sidewalk. `mended` is how far each repair has come, 0 to 1. */
export function heightAt(
  along: number,
  stops: readonly RideStop[],
  mended: readonly number[],
): number {
  return stops.reduce((height, stop, index) => {
    const at = along - stop.along;
    if (stop.look === "curb") {
      const down = clamp((at + CROSSING + RAMP_RUN) / RAMP_RUN);
      return height - CURB * Math.min(down, 1 - clamp(at / RAMP_RUN));
    }
    if (stop.look !== "slope") return height;
    const { up, top, down, steep, gentle } = SLOPE;
    const rise = steep + (gentle - steep) * mended[index]!;
    return height + rise * Math.min(clamp(at / up), 1 - clamp((at - up - top) / down));
  }, 0);
}

export type View = {
  readonly from: readonly [x: number, y: number, z: number];
  readonly at: readonly [x: number, y: number, z: number];
};
const FOLLOWING: View = { from: [13, 35, 66], at: [-3, 15, -46] };
/** Round to the side of the traveler, so that what stops them is in plain sight. */
const LOOKING: View = { from: [47, 27, 40], at: [-4, 9, -20] };
/** Further back and up, so that the whole place at the end is in the picture. */
const ARRIVING: View = { from: [13, 44, 112], at: [-3, 34, -46] };

function between(a: View, b: View, share: number): View {
  const mix = (from: View["at"], to: View["at"]): View["at"] => [
    from[0] + (to[0] - from[0]) * share,
    from[1] + (to[1] - from[1]) * share,
    from[2] + (to[2] - from[2]) * share,
  ];
  return { from: mix(a.from, b.from), at: mix(a.at, b.at) };
}

/**
 * From behind the traveler, who is at 0. `halted` goes to 1 once something has stopped them,
 * `arrived` as they get to the door.
 */
export function rideView(halted: number, arrived = 0): View {
  const behind = between(FOLLOWING, ARRIVING, ease(clamp(arrived)));
  return between(behind, LOOKING, ease(clamp(halted)));
}
