// The playable street, seen from the side: a sidewalk from home to a clinic, cut by two streets.
// Pure numbers, so the ride can be checked without a screen. Units are SVG user units.

import { clamp } from "./block-story";

export const WORLD = { width: 1480, height: 400 } as const;
export const LEVEL = { sidewalk: 300, road: 317 } as const;
/** The two streets to cross. The far side of each has a ramp; the near side has none. */
export const STREETS = [
  { from: 460, to: 590 },
  { from: 920, to: 1050 },
] as const;
export const RAMP_LENGTH = 76;
export const HOME_X = 236;
export const CLINIC_X = 1262;
export const WHEELBASE = 34;
/** The front wheel stops just before the edge. */
const STOP_SHORT = WHEELBASE + 9;
/** Where the ride ends with none, one or both corners repaired. */
export const RIDE_ENDS = [...STREETS.map(({ from }) => from - STOP_SHORT), CLINIC_X] as const;

/** Height of the ground at x: `fixed` near corners, in order, have a ramp. */
export function groundAt(x: number, fixed: number): number {
  const index = STREETS.findIndex(({ to }) => x < to + RAMP_LENGTH);
  const street = STREETS[index];
  if (!street) return LEVEL.sidewalk;
  const down =
    index < fixed ? clamp((x - street.from + RAMP_LENGTH) / RAMP_LENGTH) : Number(x >= street.from);
  const up = clamp((x - street.to) / RAMP_LENGTH);
  return LEVEL.sidewalk + (LEVEL.road - LEVEL.sidewalk) * (down - up);
}

/** How the wheelchair stands with its back wheel at x: its height, and its tilt in degrees. */
export function pose(x: number, fixed: number): { readonly y: number; readonly tilt: number } {
  const y = groundAt(x, fixed);
  const rise = groundAt(x + WHEELBASE, fixed) - y;
  return { y, tilt: (Math.atan2(rise, WHEELBASE) * 180) / Math.PI };
}

/** How far to slide the street so the rider stays in view without showing past its ends. */
export function pan(riderPx: number, viewPx: number, worldPx: number): number {
  const RIDER_AT = 0.4;
  return Math.min(Math.max(riderPx - viewPx * RIDER_AT, 0), Math.max(worldPx - viewPx, 0));
}
