import { describe, expect, it } from "vitest";
import { BLOCKS_PER_SIDE, BLOCK_SIZE, STREET_WIDTH, cityLayout } from "./city-layout";

describe("cityLayout", () => {
  it("draws the same city for the same seed", () => {
    expect(cityLayout(7)).toEqual(cityLayout(7));
    expect(cityLayout(7).buildings).not.toEqual(cityLayout(8).buildings);
  });

  it("keeps every building on its block and out of the street", () => {
    const { blocks, buildings } = cityLayout(7);

    expect(blocks).toHaveLength(BLOCKS_PER_SIDE ** 2);
    buildings.forEach(({ x, z, width, depth, height }) => {
      const onBlock = blocks.some(
        (block) =>
          Math.abs(x - block.x) + width / 2 <= BLOCK_SIZE / 2 &&
          Math.abs(z - block.z) + depth / 2 <= BLOCK_SIZE / 2,
      );
      expect(onBlock).toBe(true);
      expect(height).toBeGreaterThan(0);
    });
  });

  it("puts the barriers at street corners, never inside a block", () => {
    const { blocks, barriers } = cityLayout(7);
    const pitch = BLOCK_SIZE + STREET_WIDTH;

    expect(barriers.length).toBeGreaterThan(0);
    barriers.forEach(({ x, z }) => {
      const nearest = Math.min(
        ...blocks.map((block) => Math.max(Math.abs(x - block.x), Math.abs(z - block.z))),
      );
      expect(nearest).toBeGreaterThanOrEqual(BLOCK_SIZE / 2);
      expect(nearest).toBeLessThan(pitch);
    });
  });
});
