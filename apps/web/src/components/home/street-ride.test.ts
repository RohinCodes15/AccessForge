import { describe, expect, test } from "vitest";
import { CLINIC_X, groundAt, HOME_X, LEVEL, pan, pose, RIDE_ENDS, STREETS } from "./street-ride";

const [first, second] = STREETS;

describe("groundAt", () => {
  test("drops at a corner without a ramp only once the sidewalk ends", () => {
    expect(groundAt(first.from - 1, 0)).toBe(LEVEL.sidewalk);
    expect(groundAt(first.from, 0)).toBe(LEVEL.road);
  });

  test("slopes down to the street at a repaired corner and back up on the far side", () => {
    const halfway = (LEVEL.sidewalk + LEVEL.road) / 2;

    expect(groundAt(first.from - 38, 1)).toBeCloseTo(halfway);
    expect(groundAt((first.from + first.to) / 2, 1)).toBe(LEVEL.road);
    expect(groundAt(first.to + 38, 1)).toBeCloseTo(halfway);
  });

  test("leaves the second corner as it is when only the first is repaired", () => {
    expect(groundAt(second.from - 38, 1)).toBe(LEVEL.sidewalk);
  });
});

describe("pose", () => {
  test("stands level at home, at each blocked corner and at the clinic", () => {
    expect(pose(HOME_X, 0)).toEqual({ y: LEVEL.sidewalk, tilt: 0 });
    expect(pose(RIDE_ENDS[0], 0)).toEqual({ y: LEVEL.sidewalk, tilt: 0 });
    expect(pose(RIDE_ENDS[1], 1)).toEqual({ y: LEVEL.sidewalk, tilt: 0 });
    expect(pose(CLINIC_X, 2)).toEqual({ y: LEVEL.sidewalk, tilt: 0 });
  });

  test("tips forward down a ramp and back up the next one", () => {
    expect(pose(first.from - 60, 1).tilt).toBeGreaterThan(5);
    expect(pose(first.to + 10, 1).tilt).toBeLessThan(-5);
  });
});

describe("pan", () => {
  test("keeps the rider in view and never shows past either end of the street", () => {
    expect(pan(100, 390, 1500)).toBe(0);
    expect(pan(800, 390, 1500)).toBe(644);
    expect(pan(1490, 390, 1500)).toBe(1110);
  });

  test("stays put when the whole street fits", () => {
    expect(pan(900, 1600, 1500)).toBe(0);
  });
});
