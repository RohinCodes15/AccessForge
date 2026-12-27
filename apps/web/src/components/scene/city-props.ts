import { BufferAttribute, InstancedBufferAttribute, InstancedBufferGeometry } from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { CityModel } from "@/lib/city-model";
import { seededRandom } from "@/lib/random";
import { buildingRows, isInside, middleOf, streetLines, type Point } from "./city-mesh";
import { bar, box, lump, painted, post, type Part } from "./street-kit";

// What stands in a city besides its buildings: trees along the streets, and water towers and vents
// on the roofs. None of it is in the map data: it is decoration. Each is one small model, drawn many
// times in one call. Units are metres.

/** Where one of them stands, and what makes it rise together with its building. */
type Spot = {
  readonly at: Point;
  readonly size: number;
  /** The roof it stands on, or 0 for the street. */
  readonly floor: number;
  readonly seed: number;
  readonly distance: number;
};

const SEED = 23;
const TREE = { every: 21, clear: 4.6, most: 900, inParks: 420, within: 0.8 } as const;
/** The city is searched in squares this wide. */
const CELL_M = 40;
/** Roofs large and high enough for a water tower, and those that only get a vent. */
const TOWER_ROOF = { area: 260, lowest: 14, tallest: 95, share: 0.42 } as const;
const VENT_ROOF = { area: 320, lowest: 7 } as const;

const TREE_PARTS: readonly Part[] = [
  post([0.5, 0.7, 4], [0, 0, 0], "#6b4a35", { sides: 5 }),
  lump(3.6, [0, 6, 0], "#3f9270", 1),
  lump(2.6, [1.2, 8.4, 0.4], "#57b384", 4),
];
const TOWER_PARTS: readonly Part[] = [
  ...[-2, 2].flatMap((x) =>
    [-2, 2].map((z) => bar([x, 0, z], [x * 0.8, 5, z * 0.8], 0.6, "#39494d")),
  ),
  post([3.2, 3.4, 6.4], [0, 4.8, 0], "#a8693d", { sides: 12 }),
  post([0.1, 3.9, 3], [0, 11.2, 0], "#57727a", { sides: 12 }),
];
const VENT_PARTS: readonly Part[] = [
  box([6, 3, 4.4], [0, 0, 0], "#90a4a9"),
  post([1.5, 1.5, 0.5], [0, 3, 0], "#2a3d44", { sides: 10 }),
];

function scatter(parts: readonly Part[], spots: readonly Spot[]): InstancedBufferGeometry {
  const solid = mergeGeometries(parts.map(painted));
  const geometry = new InstancedBufferGeometry();
  geometry.setAttribute("position", solid.getAttribute("position"));
  geometry.setAttribute("normal", solid.getAttribute("normal"));
  geometry.setAttribute("tint", solid.getAttribute("color") as BufferAttribute);
  const each = (numbers: (spot: Spot) => readonly number[], size: number) =>
    new InstancedBufferAttribute(new Float32Array(spots.flatMap(numbers)), size);
  geometry.setAttribute(
    "spot",
    each(({ at, size, floor }) => [...at, floor, size], 4),
  );
  geometry.setAttribute(
    "timing",
    each(({ seed, distance }) => [seed, distance], 2),
  );
  geometry.instanceCount = spots.length;
  return geometry;
}

function distanceTo([x, z]: Point, [ax, az]: Point, [bx, bz]: Point): number {
  const [dx, dz] = [bx - ax, bz - az];
  const share = Math.max(
    0,
    Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)),
  );
  return Math.hypot(x - ax - dx * share, z - az - dz * share);
}

/** Trees along the streets and in the open, but never on a street or in a building. */
function treeSpots(model: CityModel): readonly Spot[] {
  const random = seededRandom(SEED);
  const streets = streetLines(model);
  const segments = streets.flatMap(({ points, half }) =>
    points.slice(1).map((to, index) => ({ from: points[index]!, to, half })),
  );
  const obstacles = [
    ...segments.map(({ from, to, half }) => {
      const [x, z] = middleOf([from, to]);
      const clear = half * 0.66 + 1.6;
      const reach = Math.hypot(to[0] - x, to[1] - z) + clear;
      return { x, z, reach, isHit: (at: Point) => distanceTo(at, from, to) <= clear };
    }),
    ...buildingRows(model).map(({ points }) => {
      const [x, z] = middleOf(points);
      const reach = Math.max(...points.map(([a, b]) => Math.hypot(a - x, b - z)));
      return { x, z, reach, isHit: (at: Point) => isInside(at, points) };
    }),
  ];
  // Thousands of spots against hundreds of obstacles: a spot is only held against those near it.
  const cellOf = (metres: number) => Math.floor(metres / CELL_M);
  const nearby = new Map<string, (typeof obstacles)[number][]>();
  for (const obstacle of obstacles) {
    const { x, z, reach } = obstacle;
    for (let column = cellOf(x - reach); column <= cellOf(x + reach); column += 1)
      for (let row = cellOf(z - reach); row <= cellOf(z + reach); row += 1) {
        const key = `${column},${row}`;
        const cell = nearby.get(key);
        if (cell) cell.push(obstacle);
        else nearby.set(key, [obstacle]);
      }
  }
  const isFree = (at: Point) =>
    (nearby.get(`${cellOf(at[0])},${cellOf(at[1])}`) ?? []).every(
      ({ x, z, reach, isHit }) => (at[0] - x) ** 2 + (at[1] - z) ** 2 > reach ** 2 || !isHit(at),
    );
  const alongStreets = segments.flatMap(({ from: [ax, az], to: [bx, bz], half }) => {
    const length = Math.hypot(bx - ax, bz - az);
    return Array.from({ length: Math.floor(length / TREE.every) }, (_, index): Point[] => {
      const share = ((index + 0.3 + random() * 0.4) * TREE.every) / length;
      const out = (half * 0.66 + TREE.clear) / length;
      return [-1, 1].map((side) => [
        ax + (bx - ax) * share - (bz - az) * out * side,
        az + (bz - az) * share + (bx - ax) * out * side,
      ]);
    }).flat();
  });
  const reach = model.radius * TREE.within;
  const inParks = Array.from({ length: TREE.inParks }, (): Point => {
    const [angle, out] = [random() * Math.PI * 2, Math.sqrt(random()) * reach];
    return [Math.cos(angle) * out, Math.sin(angle) * out];
  });
  // The parks first: a city with very many streets must not use up all the trees on them.
  return [...inParks, ...alongStreets]
    .filter((at) => Math.hypot(...at) < reach && isFree(at))
    .slice(0, TREE.most)
    .map((at) => ({
      at,
      size: 0.7 + random() * 0.6,
      floor: 0,
      seed: random(),
      distance: Math.hypot(...at) / model.radius,
    }));
}

function roofSpots(model: CityModel): Readonly<Record<"towers" | "vents", readonly Spot[]>> {
  const spots = buildingRows(model)
    .map(({ points, top, ...row }) => ({ ...row, at: middleOf(points), floor: top, points }))
    .filter(({ at, points }) => isInside(at, points));
  const isTower = ({ area, floor, seed }: (typeof spots)[number]) =>
    area > TOWER_ROOF.area &&
    floor > TOWER_ROOF.lowest &&
    floor < TOWER_ROOF.tallest &&
    (seed * 31) % 1 < TOWER_ROOF.share;
  return {
    towers: spots.filter(isTower).map((spot) => ({ ...spot, size: 1 + spot.seed * 0.4 })),
    vents: spots
      .filter((spot) => spot.area > VENT_ROOF.area && spot.floor > VENT_ROOF.lowest)
      .filter((spot) => !isTower(spot))
      .map((spot) => ({ ...spot, size: Math.min(2.4, Math.sqrt(spot.area) / 16) })),
  };
}

/** One geometry for the trees, one for the water towers and one for the vents. */
export function propGeometries(model: CityModel): readonly InstancedBufferGeometry[] {
  const { towers, vents } = roofSpots(model);
  return [
    scatter(TREE_PARTS, treeSpots(model)),
    scatter(TOWER_PARTS, towers),
    scatter(VENT_PARTS, vents),
  ];
}
