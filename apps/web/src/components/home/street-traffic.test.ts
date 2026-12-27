import { describe, expect, it } from "vitest";
import {
  advance,
  CAR_LENGTH,
  LANES,
  placeOf,
  REACH,
  signalsAt,
  type Car,
  type Signals,
} from "./street-traffic";

const FRAME_S = 1 / 60;
const drive = (cars: readonly Car[], isGreen: Signals, seconds: number) =>
  Array.from({ length: Math.round(seconds / FRAME_S) }).reduce<readonly Car[]>(
    (moved) => advance(moved, isGreen, FRAME_S),
    cars,
  );
const RED = { x: false, y: false };
const GREEN = { x: true, y: true };

describe("Traffic on the story's streets", () => {
  it.each(LANES.map((_, lane) => lane))("stops lane %i before its line at red", (lane) => {
    const { stopAt } = LANES[lane]!;

    const [car] = drive([{ lane, at: stopAt - 200, speed: 60 }], RED, 12);

    expect(car!.at + CAR_LENGTH / 2).toBeLessThanOrEqual(stopAt);
    expect(car!.at + CAR_LENGTH / 2).toBeGreaterThan(stopAt - 5);
  });

  it("lets a car that is past its line clear the junction", () => {
    const at = LANES[0]!.stopAt + 10;

    const [car] = drive([{ lane: 0, at, speed: 60 }], RED, 2);

    expect(car!.at).toBeGreaterThan(at + 100);
  });

  it("keeps cars apart in a queue", () => {
    const { stopAt } = LANES[0]!;
    const queue = [100, 160, 220].map((back) => ({ lane: 0, at: stopAt - back, speed: 60 }));

    const [first, second, third] = drive(queue, RED, 15);

    expect(first!.at - second!.at).toBeGreaterThan(CAR_LENGTH);
    expect(second!.at - third!.at).toBeGreaterThan(CAR_LENGTH);
  });

  it("sends a car that leaves the picture round again", () => {
    const [car] = drive([{ lane: 0, at: REACH.to - REACH.from - 10, speed: 60 }], GREEN, 1);

    expect(car!.at).toBeLessThan(200);
  });

  it("places cars along their own street, in the direction of the lane", () => {
    expect(placeOf({ lane: 0, at: 10, speed: 0 })).toEqual({ x: REACH.from + 10, y: 239 });
    expect(placeOf({ lane: 3, at: 10, speed: 0 })).toEqual({ x: 269, y: REACH.to - 10 });
  });

  it("never shows green to both streets", () => {
    const moments = Array.from({ length: 300 }, (_, index) => signalsAt(index / 10));

    expect(moments.some(({ x, y }) => x && y)).toBe(false);
    expect(moments.some(({ x }) => x) && moments.some(({ y }) => y)).toBe(true);
  });
});
