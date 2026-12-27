import { ShapeUtils, Vector2 } from "three";

// The pieces that the buildings of the maps' city are put together from: flat faces, collected into
// one mesh. Metres from the tile's north-west corner: x is east, y is up, z is south.

export type Point = readonly [x: number, z: number];
export type Corner = readonly [x: number, y: number, z: number];
/** What a face belongs to, read by the shader (map-city-shaders.ts). */
export const KIND = { wall: 0, flatRoof: 1, pitchedRoof: 2, unit: 3, tank: 4 } as const;
export type Growing = {
  readonly place: number[];
  readonly facing: number[];
  readonly wall: number[];
  readonly index: number[];
};
/** The building a face belongs to. */
export type Body = {
  readonly number: number;
  /** A number of its own from 0 to 1. */
  readonly seed: number;
  readonly base: number;
  readonly height: number;
};

export const DECIMETRES = 10;
const FULL = 127;

/** Twice the signed area: positive for an outline, negative for a courtyard. */
export const doubleArea = (ring: readonly Point[]): number =>
  ring.reduce((sum, [x, z], corner) => {
    const [nextX, nextZ] = ring[(corner + 1) % ring.length]!;
    return sum + x * nextZ - nextX * z;
  }, 0);
export const areaOf = (ring: readonly Point[]): number => Math.abs(doubleArea(ring)) / 2;

/** Adds a flat face with its corners in order. `bays` counts the windows along a wall. */
export function addFace(
  mesh: Growing,
  corners: readonly Corner[],
  [nx, ny, nz]: Corner,
  body: Body,
  kind: number,
  bays: readonly number[] = [],
): void {
  const first = mesh.place.length / 4;
  corners.forEach(([x, y, z], corner) => {
    mesh.place.push(
      Math.round(x * DECIMETRES),
      Math.round(y * DECIMETRES),
      Math.round(z * DECIMETRES),
      body.number,
    );
    mesh.facing.push(
      Math.round(nx * FULL),
      Math.round(ny * FULL),
      Math.round(nz * FULL),
      Math.round(body.seed * FULL),
    );
    mesh.wall.push(
      bays[corner] ?? 0,
      Math.round(body.base * DECIMETRES),
      Math.round(body.height * DECIMETRES),
      kind,
    );
  });
  for (let corner = 2; corner < corners.length; corner += 1)
    mesh.index.push(first, first + corner - 1, first + corner);
}

/** Which way a flat face looks, always up if it can. */
export function facingOf([a, b, c]: readonly Corner[]): Corner {
  const [ux, uy, uz] = [b![0] - a![0], b![1] - a![1], b![2] - a![2]];
  const [vx, vy, vz] = [c![0] - a![0], c![1] - a![1], c![2] - a![2]];
  const [x, y, z] = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
  const length = (Math.hypot(x, y, z) || 1) * (y < 0 ? -1 : 1);
  return [x / length, y / length, z / length];
}

/** A level face with holes in it. */
export function addLevel(
  mesh: Growing,
  [outline, ...yards]: readonly (readonly Point[])[],
  body: Body,
  y: number,
  kind: number,
): void {
  const flat = (ring: readonly Point[]) => ring.map(([x, z]) => new Vector2(x, z));
  const corners = [outline!, ...yards].flat();
  const first = mesh.place.length / 4;
  corners.forEach(([x, z]) => addFace(mesh, [[x, y, z]], [0, 1, 0], body, kind));
  ShapeUtils.triangulateShape(flat(outline!), yards.map(flat)).forEach((face) =>
    mesh.index.push(...face.map((corner) => first + corner)),
  );
}
