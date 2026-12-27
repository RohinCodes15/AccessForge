import { KIND, addFace, areaOf, type Body, type Growing, type Point } from "./map-city-faces";
import { addRoof } from "./map-city-roofs";

// Turns the building outlines of one map tile into triangles for the maps' night city. Metres from
// the tile's north-west corner: x is east, y is up, z is south. Heights are as mapped; the shader
// (map-city-shaders.ts) draws them taller, like the plain buildings under them.

export type TileBuilding = {
  /** The outline first, clockwise as seen on the map, then its courtyards the other way round. */
  readonly rings: readonly (readonly Point[])[];
  readonly height: number;
  readonly base: number;
};
export type BlockMesh = {
  /** x, y and z in decimetres, and the number of the building. */
  readonly place: Int16Array;
  /** Which way it faces, and a number of the building's own, all from -127 to 127. */
  readonly facing: Int8Array;
  /** Windows along the wall, where the building starts and ends in decimetres, and its kind. */
  readonly wall: Uint16Array;
  readonly index: Uint32Array;
  /** The buildings that are left after cutting them at the tile's edge, by number. */
  readonly buildings: readonly TileBuilding[];
};
/** A window and the wall round it. */
const BAY_M = 4.4;
/** Shorter walls than this are only corners, with no room for a window. */
const LEAST_WALL_M = 2.4;
/** Points this close to the line between their neighbours say nothing about the shape. */
const STRAIGHT_M = 0.25;
/** Cut buildings are recognised in the next tile by where the edge cuts them, to about this much. */
const SEAM_M = 24;
const EPSILON = 1e-3;

/** Cuts a ring at the edges of the tile, `size` metres wide. */
export function cutToTile(ring: readonly Point[], size: number): readonly Point[] {
  const sides = [
    { axis: 0, at: 0, isIn: (value: number) => value >= 0 },
    { axis: 0, at: size, isIn: (value: number) => value <= size },
    { axis: 1, at: 0, isIn: (value: number) => value >= 0 },
    { axis: 1, at: size, isIn: (value: number) => value <= size },
  ] as const;
  return sides.reduce<readonly Point[]>((points, { axis, at, isIn }) => {
    if (points.every((point) => isIn(point[axis]))) return points;
    return points.flatMap((point, corner): Point[] => {
      const next = points[(corner + 1) % points.length]!;
      const kept = isIn(point[axis]) ? [point] : [];
      if (isIn(point[axis]) === isIn(next[axis])) return kept;
      const share = (at - point[axis]) / (next[axis] - point[axis]);
      const cross = (from: number, to: number) => from + (to - from) * share;
      const cut: Point =
        axis === 0 ? [at, cross(point[1], next[1])] : [cross(point[0], next[0]), at];
      return [...kept, cut];
    });
  }, ring);
}

function withoutStraights(ring: readonly Point[]): readonly Point[] {
  const kept = ring.filter(([x, z], corner) => {
    const [ax, az] = ring[(corner - 1 + ring.length) % ring.length]!;
    const [bx, bz] = ring[(corner + 1) % ring.length]!;
    const length = Math.hypot(bx - ax, bz - az);
    if (length < EPSILON) return Math.hypot(x - ax, z - az) > EPSILON;
    return Math.abs((bx - ax) * (az - z) - (ax - x) * (bz - az)) / length > STRAIGHT_M;
  });
  return kept.length > 2 ? kept : ring;
}

const isOnEdge = ([x, z]: Point, [nextX, nextZ]: Point, size: number): boolean =>
  [0, size].some(
    (at) =>
      (Math.abs(x - at) < EPSILON && Math.abs(nextX - at) < EPSILON) ||
      (Math.abs(z - at) < EPSILON && Math.abs(nextZ - at) < EPSILON),
  );

/** From 0 to 1, always the same for the same place. */
function rollAt(x: number, z: number): number {
  const mixed = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453;
  return mixed - Math.floor(mixed);
}

/** The building's own number. Both halves of a building cut by a tile's edge get the same one. */
function seedOf(ring: readonly Point[], size: number, [left, top]: Point): number {
  const cut = ring.find((point, corner) =>
    isOnEdge(point, ring[(corner + 1) % ring.length]!, size),
  );
  if (!cut) return rollAt(ring[0]![0] + left, ring[0]![1] + top);
  const onSide = Math.abs(cut[0]) < EPSILON || Math.abs(cut[0] - size) < EPSILON;
  const along = ring
    .filter(([x, z]) => {
      const across = onSide ? x : z;
      return Math.abs(across - (onSide ? cut[0] : cut[1])) < EPSILON;
    })
    .map(([x, z]) => (onSide ? z + top : x + left));
  const middle = (Math.min(...along) + Math.max(...along)) / 2;
  const edge = Math.round((onSide ? cut[0] + left : cut[1] + top) / size);
  return rollAt(Math.round(middle / SEAM_M), edge);
}

function addWalls(mesh: Growing, ring: readonly Point[], body: Body, size: number): void {
  ring.forEach((from, corner) => {
    const to = ring[(corner + 1) % ring.length]!;
    const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
    // The rest of the building stands in the next tile, so there is no wall here.
    if (length < EPSILON || isOnEdge(from, to, size)) return;
    // Whole bays, so that no window is cut off at a corner.
    const bays = length < LEAST_WALL_M ? 0 : Math.max(1, Math.round(length / BAY_M));
    addFace(
      mesh,
      [
        [from[0], body.base, from[1]],
        [to[0], body.base, to[1]],
        [to[0], body.height, to[1]],
        [from[0], body.height, from[1]],
      ],
      [(to[1] - from[1]) / length, 0, -(to[0] - from[0]) / length],
      body,
      KIND.wall,
      [0, bays, bays, 0],
    );
  });
}

/**
 * The triangles of a tile's buildings. `corner` is the tile's own corner in metres, which makes a
 * building look the same in every tile that holds a piece of it.
 */
export function blockMesh(
  buildings: Iterable<TileBuilding>,
  size: number,
  corner: Point,
): BlockMesh {
  const mesh: Growing = { place: [], facing: [], wall: [], index: [] };
  const kept: TileBuilding[] = [];
  for (const building of buildings) {
    const [whole, ...holes] = building.rings;
    const outline = withoutStraights(cutToTile(whole ?? [], size));
    if (outline.length < 3 || areaOf(outline) < 1) continue;
    const rings = [
      outline,
      ...holes.map((ring) => cutToTile(ring, size)).filter((ring) => ring.length > 2),
    ];
    const body: Body = {
      number: kept.length,
      seed: seedOf(outline, size, corner),
      base: building.base,
      height: building.height,
    };
    const cut = { ...building, rings };
    kept.push(cut);
    const isCut = outline.some((point, index) =>
      isOnEdge(point, outline[(index + 1) % outline.length]!, size),
    );
    rings.forEach((ring) => addWalls(mesh, ring, body, size));
    addRoof(mesh, cut, body, isCut);
  }
  return {
    place: new Int16Array(mesh.place),
    facing: new Int8Array(mesh.facing),
    wall: new Uint16Array(mesh.wall),
    index: new Uint32Array(mesh.index),
    buildings: kept,
  };
}
