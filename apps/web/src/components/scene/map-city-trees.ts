import { seededRandom } from "@/lib/random";
import type { Point } from "./map-city-faces";

// Where trees stand on the maps: only in parks and woods that are on the map, and clear of roads,
// paths, water and buildings. How many, and exactly where, is decoration.

export type Shape = readonly (readonly Point[])[];
export type Way = { readonly points: readonly Point[]; readonly half: number };
export type Greenery = {
  readonly parks: readonly Shape[];
  readonly woods: readonly Shape[];
  readonly water: readonly Shape[];
  readonly buildings: readonly Shape[];
  readonly ways: readonly Way[];
};

/** The tile is judged in squares of this many metres. */
const CELL_M = 4;
const [TAKEN, PARK, WOOD] = [0, 1, 2] as const;
/** Metres between trees. */
const EVERY = { [PARK]: 21, [WOOD]: 11 } as const;
const MOST_TREES = 900;
const SEED = 29;

type Grid = { readonly cells: Uint8Array; readonly width: number };

/** Marks the squares whose middle lies in a shape, row by row. Holes are left out. */
function fill({ cells, width }: Grid, shape: Shape, value: number): void {
  const rows = shape.flat().map(([, z]) => z / CELL_M);
  const [from, to] = [Math.max(0, Math.floor(Math.min(...rows))), Math.max(...rows)];
  for (let row = from; row < Math.min(width, to); row += 1) {
    const z = (row + 0.5) * CELL_M;
    const crossings = shape
      .flatMap((ring) =>
        ring.flatMap(([ax, az], corner) => {
          const [bx, bz] = ring[(corner + 1) % ring.length]!;
          return az > z === bz > z ? [] : [ax + ((bx - ax) * (z - az)) / (bz - az)];
        }),
      )
      .sort((a, b) => a - b);
    for (let pair = 0; pair + 1 < crossings.length; pair += 2) {
      const start = Math.max(0, Math.round(crossings[pair]! / CELL_M));
      const end = Math.min(width, Math.round(crossings[pair + 1]! / CELL_M));
      if (end > start) cells.fill(value, row * width + start, row * width + end);
    }
  }
}

function clearWay({ cells, width }: Grid, { points, half }: Way): void {
  const reach = Math.ceil(half / CELL_M);
  points.slice(1).forEach(([bx, bz], index) => {
    const [ax, az] = points[index]!;
    const count = Math.ceil(Math.hypot(bx - ax, bz - az) / CELL_M) + 1;
    for (let step = 0; step <= count; step += 1) {
      const column = Math.floor((ax + ((bx - ax) * step) / count) / CELL_M);
      const row = Math.floor((az + ((bz - az) * step) / count) / CELL_M);
      for (let down = Math.max(0, row - reach); down <= Math.min(width - 1, row + reach); down += 1)
        for (
          let right = Math.max(0, column - reach);
          right <= Math.min(width - 1, column + reach);
          right += 1
        )
          cells[down * width + right] = TAKEN;
    }
  });
}

/** x, z, size and a number of its own for each tree of a tile. */
export function treeSpots(
  { parks, woods, water, buildings, ways }: Greenery,
  size: number,
): Float32Array {
  if (!parks.length && !woods.length) return new Float32Array();
  const width = Math.ceil(size / CELL_M);
  const grid: Grid = { cells: new Uint8Array(width * width), width };
  // In this order: what is built or wet wins over what is green.
  parks.forEach((shape) => fill(grid, shape, PARK));
  woods.forEach((shape) => fill(grid, shape, WOOD));
  [...water, ...buildings].forEach((shape) => fill(grid, shape, TAKEN));
  ways.forEach((way) => clearWay(grid, way));
  const kindAt = (column: number, row: number) =>
    column < 0 || row < 0 || column >= width || row >= width
      ? TAKEN
      : grid.cells[row * width + column]!;
  const random = seededRandom(SEED);
  const spots: number[][] = [];
  for (const kind of [WOOD, PARK] as const) {
    for (let z = 0; z < size; z += EVERY[kind]) {
      for (let x = 0; x < size; x += EVERY[kind]) {
        const at: Point = [x + random() * EVERY[kind], z + random() * EVERY[kind]];
        const [column, row] = [Math.floor(at[0] / CELL_M), Math.floor(at[1] / CELL_M)];
        const seed = random();
        const isClear = [
          [0, 0],
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ].every(([right, down]) => kindAt(column + right!, row + down!) !== TAKEN);
        if (isClear && kindAt(column, row) === kind) spots.push([...at, 0.75 + seed * 0.5, seed]);
      }
    }
  }
  // Too many are thinned evenly, so no corner of the tile stays bare.
  const step = Math.max(1, spots.length / MOST_TREES);
  const kept = Array.from(
    { length: Math.min(spots.length, MOST_TREES) },
    (_, index) => spots[Math.floor(index * step)]!,
  );
  return new Float32Array(kept.flat());
}
