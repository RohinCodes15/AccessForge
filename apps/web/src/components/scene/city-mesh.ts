import { ShapeUtils, Vector2, Vector3 } from "three";
import { DECIMETRES, outline, type CityModel } from "@/lib/city-model";
import { seededRandom } from "@/lib/random";

// Turns a city's outlines and streets into triangles. One mesh for all buildings and one for all
// streets, so the whole city costs two draw calls, and everything that moves is worked out on the
// graphics card from the numbers stored with each corner. Metres; x is east, y is up, z is south.

export type MeshData = {
  readonly position: Float32Array;
  readonly normal?: Float32Array;
  /** Four numbers per corner, read by the shader (city-shaders.ts). */
  readonly detail: Float32Array;
  /** Height of the walls each corner belongs to. */
  readonly top?: Float32Array;
  readonly index: Uint32Array;
};
export type Point = readonly [number, number];
type Growing = {
  position: number[];
  normal: number[];
  detail: number[];
  top: number[];
  index: number[];
};

/** Half the drawn width of a street in metres, by its class. Wide enough for the lamps' glow. */
const HALF_WIDTH = [0, 7, 11, 17] as const;
const SEED = 11;
/** A window and the wall round it, chunky enough to be seen from across the city. */
const BAY_M = 6.2;
/** Low and small enough to be a house, which gets a hipped roof and not a flat one. */
const HOUSE = { height: 9, area: 420, corners: 8, rise: 0.24, tallest: 5 } as const;
/** Sharp bends would otherwise throw a street's corner far out. */
const MAX_MITRE = 1.8;

const empty = (): Growing => ({ position: [], normal: [], detail: [], top: [], index: [] });
const finished = (mesh: Growing): MeshData => ({
  position: new Float32Array(mesh.position),
  normal: new Float32Array(mesh.normal),
  detail: new Float32Array(mesh.detail),
  top: new Float32Array(mesh.top),
  index: new Uint32Array(mesh.index),
});

function addWalls(mesh: Growing, points: readonly Point[], row: BuildingRow): void {
  points.forEach(([x, z], corner) => {
    const [nextX, nextZ] = points[(corner + 1) % points.length]!;
    const length = Math.hypot(nextX - x, nextZ - z);
    if (!length) return;
    const first = mesh.position.length / 3;
    mesh.position.push(
      x,
      row.base,
      z,
      nextX,
      row.base,
      nextZ,
      nextX,
      row.top,
      nextZ,
      x,
      row.top,
      z,
    );
    const normal = [-(nextZ - z) / length, 0, (nextX - x) / length];
    mesh.normal.push(...normal, ...normal, ...normal, ...normal);
    // Whole bays, so that no window is cut off at a corner.
    const bays = Math.max(1, Math.round(length / BAY_M));
    [0, bays, bays, 0].forEach((along) => {
      mesh.detail.push(along, row.seed, row.base, row.distance);
      mesh.top.push(row.top);
    });
    mesh.index.push(first, first + 1, first + 2, first, first + 2, first + 3);
  });
}

const areaOf = (points: readonly Point[]) =>
  Math.abs(
    points.reduce((sum, [x, z], corner) => {
      const [nextX, nextZ] = points[(corner + 1) % points.length]!;
      return sum + x * nextZ - nextX * z;
    }, 0),
  ) / 2;

const isHouse = (points: readonly Point[], { top, base }: BuildingRow) =>
  base === 0 &&
  top <= HOUSE.height &&
  points.length <= HOUSE.corners &&
  areaOf(points) <= HOUSE.area;

function addFlatRoof(mesh: Growing, points: readonly Point[], row: BuildingRow): void {
  const first = mesh.position.length / 3;
  // North is up for the triangulation, as in the outline, so the roof faces the sky.
  const contour = points.map(([x, z]) => new Vector2(x, -z));
  points.forEach(([x, z]) => {
    mesh.position.push(x, row.top, z);
    mesh.normal.push(0, 1, 0);
    mesh.detail.push(0, row.seed, row.base, row.distance);
    mesh.top.push(row.top);
  });
  ShapeUtils.triangulateShape(contour, []).forEach((face) =>
    mesh.index.push(...face.map((corner) => first + corner)),
  );
}

/** One slope up from every wall to a point over the middle. */
function addHippedRoof(mesh: Growing, points: readonly Point[], row: BuildingRow): void {
  const [midX, midZ] = middleOf(points);
  const rise = Math.min(HOUSE.tallest, Math.sqrt(areaOf(points)) * HOUSE.rise);
  points.forEach(([x, z], corner) => {
    const [nextX, nextZ] = points[(corner + 1) % points.length]!;
    const slope = new Vector3(nextX - x, 0, nextZ - z)
      .cross(new Vector3(midX - x, rise, midZ - z))
      .normalize();
    if (!slope.y) return;
    if (slope.y < 0) slope.negate();
    const first = mesh.position.length / 3;
    mesh.position.push(x, row.top, z, nextX, row.top, nextZ, midX, row.top + rise, midZ);
    [0, 1, 2].forEach((place) => {
      mesh.normal.push(slope.x, slope.y, slope.z);
      mesh.detail.push(0, row.seed, row.base, row.distance);
      mesh.top.push(row.top);
      mesh.index.push(first + place);
    });
  });
}

export type BuildingRow = {
  readonly top: number;
  readonly base: number;
  readonly seed: number;
  /** From the middle of the city (0) to its edge (1). Nearer buildings rise first. */
  readonly distance: number;
};

/** Whether a point lies in an outline. */
export function isInside([x, z]: Point, points: readonly Point[]): boolean {
  let isIn = false;
  points.forEach(([ax, az], corner) => {
    const [bx, bz] = points[(corner + 1) % points.length]!;
    if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) isIn = !isIn;
  });
  return isIn;
}

/** The average of the corners: inside any building that is not strongly bent. */
export const middleOf = (points: readonly Point[]): Point => [
  points.reduce((sum, [x]) => sum + x, 0) / points.length,
  points.reduce((sum, [, z]) => sum + z, 0) / points.length,
];

/** Every building's outline in metres, with what the shader and the roofs need to know. */
export function buildingRows(
  model: CityModel,
): readonly (BuildingRow & { readonly points: readonly Point[]; readonly area: number })[] {
  const random = seededRandom(SEED);
  return model.buildings.map((building) => {
    const points = outline(building).map(([x, y]): Point => [x / DECIMETRES, -y / DECIMETRES]);
    const [x, z] = points[0]!;
    return {
      points,
      area: areaOf(points),
      top: building[0]!,
      base: building[1]!,
      seed: random(),
      distance: Math.min(1, Math.hypot(x, z) / model.radius),
    };
  });
}

export function buildingMesh(model: CityModel): MeshData {
  const mesh = empty();
  for (const { points, ...row } of buildingRows(model)) {
    addWalls(mesh, points, row);
    if (isHouse(points, row)) addHippedRoof(mesh, points, row);
    else addFlatRoof(mesh, points, row);
  }
  return finished(mesh);
}

/** Sideways direction at a corner of a street, longer on a bend so its width stays the same. */
function sideways(points: readonly Point[], corner: number): Point {
  const direction = (from: Point | undefined, to: Point | undefined): Point => {
    if (!from || !to) return [0, 0];
    const length = Math.hypot(to[0] - from[0], to[1] - from[1]) || 1;
    return [(to[0] - from[0]) / length, (to[1] - from[1]) / length];
  };
  const [beforeX, beforeZ] = direction(points[corner - 1], points[corner]);
  const [afterX, afterZ] = direction(points[corner], points[corner + 1]);
  const sum: Point = [beforeX + afterX, beforeZ + afterZ];
  const length = Math.hypot(...sum) || 1;
  const mitre = Math.min(MAX_MITRE, corner > 0 && points[corner + 1] ? 2 / length : 1);
  return [(-sum[1] / length) * mitre, (sum[0] / length) * mitre];
}

/** Every street's middle line in metres, and half its drawn width. */
export const streetLines = (model: CityModel) =>
  model.streets.map(([kind = 1, ...numbers]) => ({
    kind,
    half: HALF_WIDTH[kind] ?? HALF_WIDTH[1],
    points: Array.from({ length: numbers.length / 2 }, (_, corner): Point => [
      numbers[corner * 2]! / DECIMETRES,
      -numbers[corner * 2 + 1]! / DECIMETRES,
    ]),
  }));

export function streetMesh(model: CityModel): MeshData {
  const mesh = empty();
  for (const { kind, half, points } of streetLines(model)) {
    let along = 0;
    points.forEach(([x, z], corner) => {
      const before = points[corner - 1];
      if (before) along += Math.hypot(x - before[0], z - before[1]);
      const [sideX, sideZ] = sideways(points, corner);
      const first = mesh.position.length / 3;
      const distance = Math.min(1, Math.hypot(x, z) / model.radius);
      [-1, 1].forEach((side) => {
        mesh.position.push(x + sideX * half * side, 0, z + sideZ * half * side);
        mesh.normal.push(0, 1, 0);
        mesh.detail.push(along, side, kind, distance);
      });
      if (before) mesh.index.push(first - 2, first - 1, first, first - 1, first + 1, first);
    });
  }
  return finished(mesh);
}
