import { describe, expect, it } from "vitest";
import type { CityModel } from "@/lib/city-model";
import { propGeometries } from "./city-props";

/** One street from west to east, a mid-rise north of it and a house south of it. */
const TOWN: CityModel = {
  slug: "town",
  center: { lng: 0, lat: 0 },
  radius: 200,
  buildings: [
    [30, 0, -200, 200, 200, 200, 200, 600, -200, 600],
    [5, 0, -80, -300, 80, -300, 80, -180, -80, -180],
  ],
  streets: [[2, -1800, 0, 1800, 0]],
};

const spotsOf = (kind: 0 | 1 | 2) => {
  const spots = propGeometries(TOWN)[kind]!.getAttribute("spot");
  return Array.from({ length: spots.count }, (_, index) => ({
    x: spots.getX(index),
    z: spots.getY(index),
    floor: spots.getZ(index),
  }));
};

describe("propGeometries", () => {
  it("plants trees beside the street, never on it or inside a building", () => {
    const trees = spotsOf(0);

    expect(trees.length).toBeGreaterThan(20);
    for (const { x, z, floor } of trees) {
      expect(floor).toBe(0);
      expect(Math.abs(z)).toBeGreaterThan(7);
      const isInMidRise = Math.abs(x) < 20 && z < -20 && z > -60;
      const isInHouse = Math.abs(x) < 8 && z > 18 && z < 30;
      expect(isInMidRise || isInHouse).toBe(false);
    }
  });

  it("puts one thing in the middle of a large roof and nothing on a house", () => {
    expect([...spotsOf(1), ...spotsOf(2)]).toEqual([{ x: 0, z: -40, floor: 30 }]);
  });
});
