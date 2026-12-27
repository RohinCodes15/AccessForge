import { describe, expect, it } from "vitest";
import { atX, atZ, isStreet, K } from "./block-ground";
import { BENCHES, LAMPS, MAILBOX } from "./block-models";
import { BOLLARDS } from "./block-repairs";
import { TRIP_SPOTS, type Spot } from "@/components/planner/intersection";
import { CAR_COLORS, carAt, reachOf, TRIP_ENDS, tripAt } from "./block-trip";

const inDrawing = (x: number, z: number) => [x / K + 220, z / K + 220] as const;
const standsAt = (spot: Spot) => (other: Spot) => other === spot;

describe("the trip across the intersection", () => {
  it("stops before the first barrier that stands on the way", () => {
    const atCurb = reachOf("clinic", standsAt(TRIP_SPOTS.curb));
    const atSidewalk = reachOf("clinic", standsAt(TRIP_SPOTS.sidewalk));

    expect(atCurb).toBeLessThan(atSidewalk);
    expect(reachOf("clinic", () => true)).toBe(atCurb);
    for (const reach of [atCurb, atSidewalk]) {
      const { x, z } = tripAt(reach);
      expect(isStreet(...inDrawing(x, z))).toBe(false);
    }
  });

  it("goes as far as the plan opens it once nothing is in the way", () => {
    const isFree = () => false;
    expect(reachOf("clinic", isFree)).toBe(1);
    expect(reachOf("across", isFree)).toBe(TRIP_ENDS.across);
    expect(reachOf("none", isFree)).toBe(reachOf("clinic", standsAt(TRIP_SPOTS.curb)));
  });

  it("is on the street only on the crossing in front of the first curb", () => {
    for (let step = 0; step <= 200; step += 1) {
      const [x, y] = inDrawing(tripAt(step / 200).x, tripAt(step / 200).z);
      if (!isStreet(x, y)) continue;
      expect(x).toBeGreaterThan(179);
      expect(x).toBeLessThan(269);
      expect(Math.abs(y - 44)).toBeLessThan(6);
    }
  });
});

describe("the way of the trip", () => {
  const bollards = Object.values(TRIP_SPOTS).flatMap(({ x, y, toStreet: [dx, dy] }) =>
    [-BOLLARDS.aside, BOLLARDS.aside].map(
      (aside) =>
        [
          atX(x) - dx * BOLLARDS.inland + dy * aside,
          atZ(y) - dy * BOLLARDS.inland + dx * aside,
        ] as const,
    ),
  );
  const inModel = ([x, y]: readonly [number, number, ...number[]]) => [atX(x), atZ(y)] as const;
  // Half a wheelchair is 5 wide at most here. Each has half of what stands there added.
  it.each([
    { what: "street lamps", places: LAMPS.map(inModel), room: 6.5 },
    { what: "lamps of the repairs", places: bollards, room: 6.5 },
    { what: "mailbox", places: [inModel(MAILBOX)], room: 7 },
    { what: "benches", places: BENCHES.map(inModel), room: 7 },
  ])("keeps clear of the $what", ({ places, room }) => {
    const points = Array.from({ length: 301 }, (_, step) => tripAt(step / 300));
    const nearest = Math.min(
      ...places.flatMap(([x, z]) => points.map((point) => Math.hypot(point.x - x, point.z - z))),
    );
    expect(nearest).toBeGreaterThan(room);
  });
});

describe("the cars", () => {
  it("stay on the street and never meet the trip or each other", () => {
    const { z: crossing } = tripAt(0.5);
    for (let seconds = 0; seconds < 40; seconds += 0.25) {
      const cars = CAR_COLORS.map((_, index) => carAt(index, seconds)).filter(
        ({ size }) => size > 0,
      );
      cars.forEach(({ x, z }, index) => {
        expect(isStreet(...inDrawing(x, z))).toBe(true);
        expect(Math.abs(z - crossing)).toBeGreaterThan(20);
        cars.slice(index + 1).forEach((other) => {
          expect(Math.hypot(x - other.x, z - other.z)).toBeGreaterThan(24);
        });
      });
    }
  });
});
