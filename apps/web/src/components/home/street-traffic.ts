// Cars on the story's two streets: they keep their distance and stop at red. Pure numbers.

import { STREET } from "./block-story";

export type Lane = {
  readonly axis: "x" | "y";
  readonly direction: 1 | -1;
  /** The middle of the lane, measured across the street. */
  readonly offset: number;
  /** Where cars wait at red, measured along the lane from where they enter. */
  readonly stopAt: number;
};
export type Car = { readonly lane: number; readonly at: number; readonly speed: number };
export type Signals = { readonly x: boolean; readonly y: boolean };

/** How far the streets run, well past the edges of the picture. */
export const REACH = { from: -300, to: 800 } as const;
export const LANE_LENGTH = REACH.to - REACH.from;
export const CAR_LENGTH = 40;

const CROSSWALK_X = 158;
const CROSSWALK_Y = 128;
const STANDOFF = 6;

/** Traffic keeps to the right. Every lane has one line, before the crossing or the junction. */
export const LANES: readonly Lane[] = [
  { axis: "x", direction: 1, offset: 239, stopAt: CROSSWALK_X - REACH.from - STANDOFF },
  {
    axis: "x",
    direction: -1,
    offset: 195,
    stopAt: REACH.to - STREET.alongY.to - STANDOFF,
  },
  { axis: "y", direction: 1, offset: 223, stopAt: CROSSWALK_Y - REACH.from - STANDOFF },
  {
    axis: "y",
    direction: -1,
    offset: 269,
    stopAt: REACH.to - STREET.alongX.to - STANDOFF,
  },
];

const TOP_SPEED = 85;
const BRAKING = 70;
const PICKUP = 45;
const GAP = 14;

/** One step of the traffic. `at` is the middle of a car. */
export function advance(cars: readonly Car[], isGreen: Signals, seconds: number): readonly Car[] {
  return cars.map((car) => {
    const lane = LANES[car.lane]!;
    const nose = car.at + CAR_LENGTH / 2;
    const ahead = cars
      .filter((other) => other !== car && other.lane === car.lane)
      .map((other) => ((other.at - car.at + LANE_LENGTH) % LANE_LENGTH) - CAR_LENGTH - GAP);
    const toLine = lane.stopAt - nose;
    const isHeld = !isGreen[lane.axis] && toLine > -STANDOFF / 2;
    const room = Math.max(0, Math.min(...ahead, isHeld ? toLine : Infinity));
    const safe = Math.min(TOP_SPEED, Math.sqrt(2 * BRAKING * room));
    const speed = Math.min(safe, car.speed + PICKUP * seconds);
    return { ...car, speed, at: (car.at + Math.min(speed * seconds, room)) % LANE_LENGTH };
  });
}

export function placeOf({ lane, at }: Car): { readonly x: number; readonly y: number } {
  const { axis, direction, offset } = LANES[lane]!;
  const along = direction > 0 ? REACH.from + at : REACH.to - at;
  return axis === "x" ? { x: along, y: offset } : { x: offset, y: along };
}

const CYCLE_S = 15;
const GREEN_S = 6;

/** Each street has its turn, with a moment of red for both in between. */
export function signalsAt(seconds: number): Signals {
  const at = seconds % CYCLE_S;
  return { x: at < GREEN_S, y: at > CYCLE_S / 2 && at < CYCLE_S / 2 + GREEN_S };
}
