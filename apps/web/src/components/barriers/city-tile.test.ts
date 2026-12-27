import { classifyRings, type VectorTile } from "@mapbox/vector-tile";
import { describe, expect, it } from "vitest";
import { clearOf, readTile } from "./city-tile";

const EXTENT = 4096;
const SIZE = 2048;
type Item = {
  readonly type?: number;
  readonly properties: Record<string, unknown>;
  readonly lines: readonly (readonly (readonly [number, number])[])[];
};
const layerOf = (items: readonly Item[]) => ({
  length: items.length,
  feature: (index: number) => ({
    extent: EXTENT,
    type: items[index]!.type ?? 3,
    properties: items[index]!.properties,
    loadGeometry: () => items[index]!.lines.map((line) => line.map(([x, y]) => ({ x, y }))),
  }),
});
const tileOf = (layers: Record<string, readonly Item[]>) =>
  ({
    layers: Object.fromEntries(
      Object.entries(layers).map(([name, items]) => [name, layerOf(items)]),
    ),
  }) as unknown as VectorTile;
const square = (at: number, wide: number) =>
  [
    [at, at],
    [at + wide, at],
    [at + wide, at + wide],
    [at, at + wide],
    [at, at],
  ] as const;

describe("readTile", () => {
  it("reads outlines in metres and skips what is hidden or has no height", () => {
    // Arrange
    const tile = tileOf({
      building: [
        { properties: { render_height: 20, render_min_height: 5 }, lines: [square(200, 100)] },
        { properties: { render_height: 90, hide_3d: true }, lines: [square(200, 100)] },
        { properties: { render_height: 5, render_min_height: 5 }, lines: [square(200, 100)] },
      ],
    });

    // Act
    const buildings = [...readTile(tile, SIZE, classifyRings).buildings()];

    // Assert
    expect(buildings).toEqual([
      {
        height: 20,
        base: 5,
        rings: [
          [
            [100, 100],
            [150, 100],
            [150, 150],
            [100, 150],
          ],
        ],
      },
    ]);
  });

  it("sorts green ground, and keeps wide roads wider than paths but tunnels out", () => {
    const line = [[0, 0] as const, [EXTENT, 0] as const];
    const tile = tileOf({
      landcover: [
        { properties: { class: "grass", subclass: "park" }, lines: [square(0, 100)] },
        { properties: { class: "wood", subclass: "forest" }, lines: [square(200, 100)] },
        { properties: { class: "sand", subclass: "beach" }, lines: [square(400, 100)] },
      ],
      water: [{ properties: {}, lines: [square(600, 100)] }],
      transportation: [
        { type: 2, properties: { class: "primary" }, lines: [line] },
        { type: 2, properties: { class: "path" }, lines: [line] },
        { type: 2, properties: { class: "primary", brunnel: "tunnel" }, lines: [line] },
      ],
    });

    const { parks, woods, water, ways } = readTile(tile, SIZE, classifyRings).greenery();

    expect([parks.length, woods.length, water.length, ways.length]).toEqual([1, 1, 1, 2]);
    expect(ways[0]!.half).toBeGreaterThan(ways[1]!.half);
    expect(ways[0]!.points[1]).toEqual([SIZE, 0]);
  });
});

describe("clearOf", () => {
  it("leaves out only the buildings a landmark stands in for", () => {
    const at = (x: number) => ({
      rings: [
        [
          [x, 0],
          [x + 10, 0],
          [x + 10, 10],
          [x, 10],
        ],
      ] as const,
      height: 10,
      base: 0,
    });

    const kept = [...clearOf([at(0), at(200)], [{ x: 0, z: 0, clearM: 50 }])];

    expect(kept).toEqual([at(200)]);
  });
});
