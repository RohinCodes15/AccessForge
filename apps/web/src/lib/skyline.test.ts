import { describe, expect, test } from "vitest";
import type { CityModel } from "./city-model";
import { SKYLINE_HEIGHT, SKYLINE_WIDTH, skylineLayers } from "./skyline";

/** 48 m from edge to edge, so one drawing unit is one decimetre and x = 0 is unit 240. */
const RADIUS = 24;

function city(...buildings: readonly (readonly [number, number, number])[]): CityModel {
  return {
    slug: "test",
    center: { lng: 0, lat: 0 },
    radius: RADIUS,
    buildings: buildings.map(([height, from, to]) => [
      ...[height, 0],
      ...[from, -230, to, -230, to, -210, from, -210],
    ]),
    streets: [],
  };
}

const windowsOf = (paths: readonly string[]) =>
  paths.map((path) =>
    [...path.matchAll(/M([\d.]+) ([\d.]+)h/g)].map(([, x, y]) => ({ x: Number(x), y: Number(y) })),
  );

describe("skylineLayers", () => {
  test("keeps every lit window on the front of its building", () => {
    // Arrange: one building from unit 40 to unit 140, as high as the drawing.
    const model = city([60, -200, -100]);

    // Act
    const near = skylineLayers(model).at(-1)!;

    // Assert
    const windows = windowsOf(near.windows).flat();
    expect(windows.length).toBeGreaterThan(20);
    for (const { x, y } of windows) {
      expect(x).toBeGreaterThan(40);
      expect(x).toBeLessThan(140);
      expect(y).toBeGreaterThan(0);
      expect(y).toBeLessThan(SKYLINE_HEIGHT);
    }
  });

  test("orders the groups of windows from west to east", () => {
    // Arrange: a front along the whole street.
    const model = city([60, -240, 239]);

    // Act
    const groups = windowsOf(skylineLayers(model).at(-1)!.windows);

    // Assert
    const west = groups[0]!.map(({ x }) => x);
    const east = groups.at(-1)!.map(({ x }) => x);
    expect(Math.max(...west)).toBeLessThan(SKYLINE_WIDTH * 0.1);
    expect(Math.min(...east)).toBeGreaterThan(SKYLINE_WIDTH * 0.9);
  });

  test("leaves a shed without windows and draws the same city every time", () => {
    // Arrange: a shed beside a tower.
    const model = city([60, 100, 200], [1, -200, -196]);

    // Act
    const first = skylineLayers(model);
    const again = skylineLayers(model);

    // Assert
    const windows = windowsOf(first.at(-1)!.windows).flat();
    expect(windows.every(({ x }) => x > SKYLINE_WIDTH / 2)).toBe(true);
    expect(again).toEqual(first);
  });
});
