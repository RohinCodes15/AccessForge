import { ShapeUtils, Vector2 } from "three";
import { DECIMETRES, METRES_PER_DEGREE, outline, type CityModel } from "@/lib/city-model";
import { seededRandom } from "@/lib/random";

// Turns a city's outlines and streets into triangles. One mesh for all buildings and one for all
// streets, so the whole city costs two draw calls, and everything that moves is worked out on the
// graphics card from the numbers stored with each corner. Metres; x is east, y is up, z is south.

export type MeshData = {
  readonly position: Float32Array;
  readonly normal?: Float32Array;
  /** Four numbers per corner, read by the shader (city-shaders.ts). */
  readonly detail: Float32Array;
  readonly index: Uint32Array;
};
type Point = readonly [number, number];
type Growing = { position: number[]; normal: number[]; detail: number[]; index: number[] };

/** Half the drawn width of a street in metres, by its class. Wide enough for the lamps' glow. */
const HALF_WIDTH = [0, 7, 11, 17] as const;
const SEED = 11;
/** Sharp bends would otherwise throw a street's corner far out. */
const MAX_MITRE = 1.8;

const empty = (): Growing => ({ position: [], normal: [], detail: [], index: [] });
const finished = (mesh: Growing): MeshData => ({
  position: new Float32Array(mesh.position),
  normal: new Float32Array(mesh.normal),
  detail: new Float32Array(mesh.detail),
  index: new Uint32Array(mesh.index),
});

/** Where a coordinate is in the scene. */
export function scenePoint(
  center: CityModel["center"],
  { lng, lat }: CityModel["center"],
): Point {
  const lngMetres = METRES_PER_DEGREE * Math.cos((center.lat * Math.PI) / 180);
  return [(lng - center.lng) * lngMetres, -(lat - center.lat) * METRES_PER_DEGREE];
}

function addWalls(mesh: Growing, points: readonly Point[], row: BuildingRow): void {
  points.forEach(([x, z], corner) => {
    const [nextX, nextZ] = points[(corner + 1) % points.length]!;
    const length = Math.hypot(nextX - x, nextZ - z);
    if (!length) return;
    const first = mesh.position.length / 3;
    mesh.position.push(x, row.base, z, nextX, row.base, nextZ, nextX, row.top, nextZ, x, row.top, z);
    const normal = [-(nextZ - z) / length, 0, (nextX - x) / length];
    mesh.normal.push(...normal, ...normal, ...normal, ...normal);
    // Metres along the wall place the windows.
    [0, length, length, 0].forEach((along) =>
      mesh.detail.push(along, row.seed, row.base, row.distance),
    );
    mesh.index.push(first, first + 1, first + 2, first, first + 2, first + 3);
  });
}

function addRoof(mesh: Growing, points: readonly Point[], row: BuildingRow): void {
  const first = mesh.position.length / 3;
  // North is up for the triangulation, as in the outline, so the roof faces the sky.
  const contour = points.map(([x, z]) => new Vector2(x, -z));
  points.forEach(([x, z]) => {
    mesh.position.push(x, row.top, z);
    mesh.normal.push(0, 1, 0);
    mesh.detail.push(0, row.seed, row.base, row.distance);
  });
  ShapeUtils.triangulateShape(contour, []).forEach((face) =>
    mesh.index.push(...face.map((corner) => first + corner)),
  );
}

type BuildingRow = {
  readonly top: number;
  readonly base: number;
  readonly seed: number;
  /** From the middle of the city (0) to its edge (1). Nearer buildings rise first. */
  readonly distance: number;
};

export function buildingMesh(model: CityModel): MeshData {
  const random = seededRandom(SEED);
  const mesh = empty();
  for (const building of model.buildings) {
    const points = outline(building).map(([x, y]): Point => [x / DECIMETRES, -y / DECIMETRES]);
    const [x, z] = points[0]!;
    const row: BuildingRow = {
      top: building[0]!,
      base: building[1]!,
      seed: random(),
      distance: Math.min(1, Math.hypot(x, z) / model.radius),
    };
    addWalls(mesh, points, row);
    addRoof(mesh, points, row);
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

export function streetMesh(model: CityModel): MeshData {
  const mesh = empty();
  for (const [kind = 1, ...numbers] of model.streets) {
    const points: readonly Point[] = Array.from({ length: numbers.length / 2 }, (_, corner) => [
      numbers[corner * 2]! / DECIMETRES,
      -numbers[corner * 2 + 1]! / DECIMETRES,
    ]);
    const half = HALF_WIDTH[kind] ?? HALF_WIDTH[1];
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
      if (before) mesh.index.push(first - 2, first, first - 1, first - 1, first, first + 1);
    });
  }
  return finished(mesh);
}
