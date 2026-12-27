// The lie of the land on the story's corner: curbs, curb ramps, and how a wheelchair takes them.
// Pure numbers, shared by the 3D scene and its tests. As in the story, x and y run along the
// ground; heights are measured from the sidewalk, so the street lies below zero.

import { clamp, LEG_STARTS, positionAt, STREET } from "./block-story";

export const CURB = 4;

export type Ramp = {
  /** The direction it runs in, the middle of its width, and the curb line it meets. */
  readonly axis: "x" | "y";
  readonly middle: number;
  readonly edge: number;
  /** Which way the sidewalk lies from the curb line. */
  readonly inland: 1 | -1;
  readonly run: number;
  readonly halfWidth: number;
};

export type StoryRamp = Ramp & {
  readonly id: "ramp-near" | "ramp-far" | "existing-cross" | "existing-side";
};

/** The two missing ramps, and the two on the middle corner that are there from the start. */
export const RAMPS: readonly StoryRamp[] = [
  {
    id: "ramp-near",
    axis: "y",
    middle: 180,
    edge: STREET.alongX.to,
    inland: 1,
    run: 24,
    halfWidth: 11,
  },
  {
    id: "ramp-far",
    axis: "x",
    middle: 150,
    edge: STREET.alongY.to,
    inland: 1,
    run: 24,
    halfWidth: 11,
  },
  {
    id: "existing-cross",
    axis: "y",
    middle: 180,
    edge: STREET.alongX.from,
    inland: -1,
    run: 17,
    halfWidth: 9,
  },
  {
    id: "existing-side",
    axis: "x",
    middle: 150,
    edge: STREET.alongY.from,
    inland: -1,
    run: 17,
    halfWidth: 9,
  },
];
export const rampOf = (id: StoryRamp["id"]): StoryRamp => RAMPS.find((ramp) => ramp.id === id)!;
const FLARE = 6;

/** How far a ramp lowers the sidewalk here: 1 at the curb line, 0 beyond the ramp and its flares. */
export function rampShare(ramp: Ramp, x: number, y: number): number {
  const [along, across] = ramp.axis === "x" ? [x, y] : [y, x];
  const inland = (along - ramp.edge) * ramp.inland;
  if (inland < 0) return 0;
  const lengthways = 1 - clamp(inland / ramp.run);
  const sideways = 1 - clamp((Math.abs(across - ramp.middle) - ramp.halfWidth) / FLARE);
  return Math.min(lengthways, sideways);
}

const isBetween = (value: number, { from, to }: { readonly from: number; readonly to: number }) =>
  value > from && value < to;

/** The height of the ground once every ramp is built. */
export function heightAt(x: number, y: number): number {
  if (isBetween(x, STREET.alongY) || isBetween(y, STREET.alongX)) return -CURB;
  return -CURB * Math.max(...RAMPS.map((ramp) => rampShare(ramp, x, y)));
}

export type Pose = {
  readonly x: number;
  readonly y: number;
  readonly height: number;
  /** Radians about the vertical. Zero faces along y, a quarter turn faces along x. */
  readonly heading: number;
  /** Radians; positive with the front wheels lower than the back. */
  readonly pitch: number;
};

/** The turn at the corner takes this share of the trip on each side of it. */
const TURN_SHARE = 0.025;
const WHEELBASE = 10;

/** Where the traveller is after this share of the trip, and how the wheelchair sits there. */
export function poseAt(share: number): Pose {
  const { x, y } = positionAt(share);
  const corner = LEG_STARTS[1]!;
  const turned = clamp((share - corner + TURN_SHARE) / (2 * TURN_SHARE));
  const heading = Math.PI - (Math.PI / 2) * turned;
  const [dx, dy] = [(Math.sin(heading) * WHEELBASE) / 2, (Math.cos(heading) * WHEELBASE) / 2];
  const front = heightAt(x + dx, y + dy);
  const back = heightAt(x - dx, y - dy);
  return {
    x,
    y,
    height: (front + back) / 2,
    heading,
    pitch: Math.atan2(back - front, WHEELBASE),
  };
}
