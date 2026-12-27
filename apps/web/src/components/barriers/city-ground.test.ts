import { describe, expect, it } from "vitest";
import { metresIn, middleOf, placeOf, tilesAround } from "./city-ground";

const FREMONT = { lng: -121.9886, lat: 37.5485 };

describe("the ground of the maps' city", () => {
  it("lists the tile under the spot first, and no more than asked for", () => {
    const tiles = tilesAround(FREMONT, 3000, 4);
    const under = metresIn(placeOf(tiles[0]!), FREMONT);

    expect(tiles).toHaveLength(4);
    expect(under.x).toBeGreaterThanOrEqual(0);
    expect(under.x).toBeLessThan(placeOf(tiles[0]!).size);
    expect(under.z).toBeGreaterThanOrEqual(0);
    expect(under.z).toBeLessThan(placeOf(tiles[0]!).size);
  });

  it("lists only tiles that exist at the edge of the world", () => {
    const tiles = tilesAround({ lng: -180, lat: 0 }, 5000, 20);

    expect(tiles.every(({ x }) => x >= 0)).toBe(true);
  });

  it("finds a building's middle where the building is", () => {
    // Arrange
    const place = placeOf(tilesAround(FREMONT, 100, 1)[0]!);
    const { x, z } = metresIn(place, FREMONT);
    const outline = [
      [x - 5, z - 5],
      [x + 5, z - 5],
      [x + 5, z + 5],
      [x - 5, z + 5],
    ] as const;

    // Act
    const middle = middleOf({ rings: [outline], height: 5, base: 0 }, place);

    // Assert
    expect(middle.lng).toBeCloseTo(FREMONT.lng, 6);
    expect(middle.lat).toBeCloseTo(FREMONT.lat, 6);
  });
});
