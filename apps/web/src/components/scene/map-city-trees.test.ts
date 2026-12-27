import { describe, expect, it } from "vitest";
import type { Point } from "./map-city-faces";
import { treeSpots, type Greenery } from "./map-city-trees";

const SIZE = 1000;
const NOTHING: Greenery = { parks: [], woods: [], water: [], buildings: [], ways: [] };
const box = (x: number, z: number, wide: number): readonly Point[] => [
  [x, z],
  [x + wide, z],
  [x + wide, z + wide],
  [x, z + wide],
];
const spotsOf = (greenery: Partial<Greenery>) => {
  const flat = treeSpots({ ...NOTHING, ...greenery }, SIZE);
  return Array.from({ length: flat.length / 4 }, (_, tree) => [
    flat[tree * 4]!,
    flat[tree * 4 + 1]!,
  ]);
};
const isIn = ([x, z]: readonly number[], left: number, top: number, wide: number) =>
  x! >= left && x! <= left + wide && z! >= top && z! <= top + wide;

describe("treeSpots", () => {
  it("plants nothing where the map has no park or wood", () => {
    expect(spotsOf({ buildings: [[box(100, 100, 50)]] })).toEqual([]);
  });

  it("keeps every tree inside the park", () => {
    const spots = spotsOf({ parks: [[box(200, 200, 300)]] });

    expect(spots.length).toBeGreaterThan(20);
    expect(spots.every((spot) => isIn(spot, 200, 200, 300))).toBe(true);
  });

  it("keeps ponds, buildings and paths clear", () => {
    const spots = spotsOf({
      woods: [[box(0, 0, 600)]],
      water: [[box(100, 100, 100)]],
      buildings: [[box(300, 100, 100)]],
      ways: [
        {
          half: 7,
          points: [
            [0, 450],
            [600, 450],
          ],
        },
      ],
    });

    expect(spots.length).toBeGreaterThan(100);
    expect(spots.some((spot) => isIn(spot, 100, 100, 100))).toBe(false);
    expect(spots.some((spot) => isIn(spot, 300, 100, 100))).toBe(false);
    expect(spots.some(([, z]) => Math.abs(z! - 450) < 7)).toBe(false);
  });

  it("thins a tile full of woods evenly, to its far corner", () => {
    const spots = spotsOf({ woods: [[box(0, 0, SIZE)]] });

    expect(spots).toHaveLength(900);
    expect(spots.some((spot) => isIn(spot, 800, 800, 200))).toBe(true);
  });

  it("plants the same trees every time", () => {
    const park = { parks: [[box(200, 200, 300)]] };
    expect(spotsOf(park)).toEqual(spotsOf(park));
  });
});
