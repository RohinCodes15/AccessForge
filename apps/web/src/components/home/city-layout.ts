// The model city behind the headline, as plain numbers: blocks, buildings and barriers on a grid.
// Kept apart from the drawing code so it can be checked without WebGL.

import { seededRandom } from "./confetti-pieces";

export type Building = {
  readonly x: number;
  readonly z: number;
  readonly width: number;
  readonly depth: number;
  readonly height: number;
  /** Seconds after the scene starts that this building begins to rise. */
  readonly delay: number;
};
export type Spot = { readonly x: number; readonly z: number };
export type CityLayout = {
  readonly blocks: readonly Spot[];
  readonly buildings: readonly Building[];
  readonly barriers: readonly Spot[];
};

export const BLOCKS_PER_SIDE = 7;
export const BLOCK_SIZE = 4;
export const STREET_WIDTH = 1.5;
const LOTS_PER_SIDE = 2;
const LOT_GAP = 0.3;
const SIDEWALK = 0.35;
const TALLEST = 5.6;
const LOWEST = 0.7;
const RISE_SPREAD_S = 1.1;
/** Which street corners carry a barrier, as block column and row. Near the middle, so the turning
    city never swings one behind the headline for long. */
const BARRIER_CORNERS = [
  [2, 1],
  [3, 2],
  [1, 3],
  [4, 3],
  [2, 4],
] as const;

const PITCH = BLOCK_SIZE + STREET_WIDTH;
const blockCentre = (index: number) => (index - (BLOCKS_PER_SIDE - 1) / 2) * PITCH;

export function cityLayout(seed: number): CityLayout {
  const random = seededRandom(seed);
  const indexes = Array.from({ length: BLOCKS_PER_SIDE }, (_, index) => index);
  const blocks = indexes.flatMap((column) =>
    indexes.map((row) => ({ x: blockCentre(column), z: blockCentre(row) })),
  );
  const reach = Math.hypot(blockCentre(0), blockCentre(0));
  const lot = (BLOCK_SIZE - SIDEWALK * 2 - LOT_GAP) / LOTS_PER_SIDE;
  const buildings = blocks.flatMap((block) =>
    [-1, 1].flatMap((sideX) =>
      [-1, 1].map((sideZ): Building => {
        const x = block.x + (sideX * (lot + LOT_GAP)) / 2;
        const z = block.z + (sideZ * (lot + LOT_GAP)) / 2;
        const distance = Math.min(1, Math.hypot(x, z) / reach);
        // A downtown: tall in the middle, low at the edges.
        const height =
          LOWEST + (TALLEST - LOWEST) * (1 - distance) ** 1.7 * (0.35 + random() * 0.65);
        return {
          x,
          z,
          width: lot * (0.72 + random() * 0.28),
          depth: lot * (0.72 + random() * 0.28),
          height,
          delay: distance * RISE_SPREAD_S + random() * 0.25,
        };
      }),
    ),
  );
  const barriers = BARRIER_CORNERS.map(([column, row]) => ({
    x: blockCentre(column) + PITCH / 2,
    z: blockCentre(row) + PITCH / 2,
  }));
  return { blocks, buildings, barriers };
}
