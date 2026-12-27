import { CatmullRomCurve3, Vector3 } from "three";
import { TILE, TRIP_SPOTS, type Spot, type Trip } from "@/components/planner/intersection";
import { atX, atZ, K } from "./block-ground";

// The one trip across the planner's intersection, from the apartments to the clinic, and the cars
// on the street that it does not cross. Where everything is at a time, with nothing to draw.

/** In the units of the drawing: along the front, over the crossing, and in to the clinic. */
const PATH = [
  [60, 84],
  [86, 90],
  [108, 94],
  [126, 86],
  [138, 62],
  [156, 44],
  [180, 44],
  [224, 44],
  [268, 44],
  [286, 52],
  [292, 72],
  [298, 88],
  [312, 94],
  [328, 94],
  [342, 102],
  [360, 109],
  [386, 107],
] as const;
const curve = new CatmullRomCurve3(
  PATH.map(([x, y]) => new Vector3(atX(x), 0, atZ(y))),
  false,
  "centripetal",
);
export const TRIP_LENGTH = curve.getLength();

export type TripPoint = {
  readonly x: number;
  readonly z: number;
  /** Radians about the vertical; zero faces along z. */
  readonly heading: number;
};
/** Where the trip is after a share of its length. */
export function tripAt(share: number): TripPoint {
  const at = Math.min(1, Math.max(0, share));
  const { x, z } = curve.getPointAt(at);
  const ahead = curve.getTangentAt(at);
  return { x, z, heading: Math.atan2(ahead.x, ahead.z) };
}

const STEPS = 400;
/** The share of the trip that comes nearest to a place. */
function shareNear(x: number, y: number): number {
  const place = new Vector3(atX(x), 0, atZ(y));
  const far = (index: number) => curve.getPointAt(index / STEPS).distanceTo(place);
  const nearest = Array.from({ length: STEPS + 1 }, (_, index) => index).reduce((a, b) =>
    far(b) < far(a) ? b : a,
  );
  return nearest / STEPS;
}
/** Where each place on the way stops the trip for as long as its barrier stands. */
const STOPS = [
  { spot: TRIP_SPOTS.curb, at: shareNear(146, 51) },
  { spot: TRIP_SPOTS.sidewalk, at: shareNear(288, 60) },
] as const satisfies readonly { readonly spot: Spot; readonly at: number }[];

/** The end of each trip that the plan can open: 1 is the clinic. */
export const TRIP_ENDS = {
  none: STOPS[0].at,
  across: shareNear(328, 94),
  clinic: 1,
} as const satisfies Record<Trip, number>;

/** How far the trip gets while barriers stand at these places. */
export const reachOf = (trip: Trip, blocked: (spot: Spot) => boolean): number =>
  STOPS.find(({ spot }) => blocked(spot))?.at ?? TRIP_ENDS[trip];

/** The cars of the main street: one lane each way, with the median between them. */
const LANES = [
  { y: 280, way: 1 },
  { y: 152, way: -1 },
] as const;
const CARS = [
  { lane: 0, gap: 0, color: 0 },
  { lane: 1, gap: 0.12, color: 4 },
  { lane: 0, gap: 0.46, color: 2 },
  { lane: 1, gap: 0.62, color: 3 },
] as const;
export const CAR_COLORS = CARS.map(({ color }) => color);
/** Seconds between two visits of the same car, and how much of that it is on the block. */
const ROUND_S = 17;
const ON_BLOCK = 0.36;
/** The share of the crossing in which a car comes in or goes out at an edge. */
const EDGE = 0.1;

export type CarPlace = {
  readonly x: number;
  readonly z: number;
  readonly heading: number;
  /** 0 is off the block. A car grows as it drives on, and shrinks as it leaves. */
  readonly size: number;
};
export function carAt(index: number, seconds: number): CarPlace {
  const { lane, gap } = CARS[index]!;
  const { y, way } = LANES[lane];
  const share = ((seconds / ROUND_S + gap) % 1) / ON_BLOCK;
  const along = way > 0 ? share : 1 - share;
  const inset = 24;
  return {
    x: atX(inset + along * (TILE.width - 2 * inset)),
    z: atZ(y),
    heading: (way * Math.PI) / 2,
    size: share >= 1 ? 0 : Math.min(1, share / EDGE, (1 - share) / EDGE),
  };
}
/** How large the traveller is beside the buildings of the block. */
export const TRAVELER_SIZE = 0.62;
/** Units a second, for someone who is not in a hurry. */
export const TRAVEL_SPEED = 30 * K;
