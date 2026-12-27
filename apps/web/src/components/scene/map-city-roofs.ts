import { isInside } from "./city-mesh";
import {
  KIND,
  addFace,
  addLevel,
  areaOf,
  doubleArea,
  facingOf,
  type Body,
  type Corner,
  type Growing,
  type Point,
} from "./map-city-faces";

// The roofs of the maps' city: pitched ones on houses, and flat ones with a rim and what stands on
// them on everything larger.

/** The rim round a flat roof. */
const PARAPET_M = 0.7;
/** Low and small enough to be a house, which gets a pitched roof. */
const HOUSE = { height: 9.5, least: 24, area: 460, corners: 16 } as const;
const PITCH = 0.6;
const TALLEST_ROOF_M = 4;
const EAVE_M = 0.45;
/** An outline that fills this much of the rectangle around it gets that rectangle's roof. */
const FILLS = 0.76;
/** The share of houses whose roof ends in a gable. */
const GABLES = 0.42;

type Rectangle = {
  readonly middle: Point;
  /** Unit vector along the longer side. */
  readonly along: Point;
  readonly long: number;
  readonly short: number;
};

/** The smallest rectangle around an outline, lying along one of its walls. Half-lengths. */
export function rectangleAround(ring: readonly Point[]): Rectangle {
  const candidates = ring.map(([x, z], corner): Rectangle => {
    const [nextX, nextZ] = ring[(corner + 1) % ring.length]!;
    const length = Math.hypot(nextX - x, nextZ - z) || 1;
    const [ux, uz] = [(nextX - x) / length, (nextZ - z) / length];
    const us = ring.map(([px, pz]) => px * ux + pz * uz);
    const vs = ring.map(([px, pz]) => pz * ux - px * uz);
    const [left, right] = [Math.min(...us), Math.max(...us)];
    const [top, foot] = [Math.min(...vs), Math.max(...vs)];
    const [u, v] = [(left + right) / 2, (top + foot) / 2];
    const [width, depth] = [(right - left) / 2, (foot - top) / 2];
    const middle: Point = [u * ux - v * uz, u * uz + v * ux];
    return width >= depth
      ? { middle, along: [ux, uz], long: width, short: depth }
      : { middle, along: [-uz, ux], long: depth, short: width };
  });
  return candidates.reduce((best, next) =>
    next.long * next.short < best.long * best.short ? next : best,
  );
}

/** A roof with a ridge over the longer side, its ends sloped or closed by a gable. */
function addRidgedRoof(mesh: Growing, around: Rectangle, body: Body): void {
  const { middle, along } = around;
  const [long, short] = [around.long + EAVE_M, around.short + EAVE_M];
  const hasGable = (body.seed * 7) % 1 < GABLES;
  const ridge = hasGable ? long : Math.max(0, long - short);
  const top = body.height + Math.min(TALLEST_ROOF_M, short * PITCH);
  const at = (u: number, v: number, y: number): Corner => [
    middle[0] + along[0] * u - along[1] * v,
    y,
    middle[1] + along[1] * u + along[0] * v,
  ];
  const low = body.height;
  [-1, 1].forEach((side) => {
    const slope = [
      at(-long, side * short, low),
      at(long, side * short, low),
      at(ridge, 0, top),
      at(-ridge, 0, top),
    ];
    addFace(mesh, slope, facingOf(slope), body, KIND.pitchedRoof);
    const end = [
      at(side * long, -short, low),
      at(side * long, short, low),
      at(side * ridge, 0, top),
    ];
    if (hasGable) addFace(mesh, end, [along[0] * side, 0, along[1] * side], body, KIND.wall);
    else addFace(mesh, end, facingOf(end), body, KIND.pitchedRoof);
  });
}

/** The ring moved inward by `meters`, or null where the shape is too narrow for that. */
export function inset(ring: readonly Point[], meters: number): readonly Point[] | null {
  const inward = (from: Point, to: Point): Point => {
    const length = Math.hypot(to[0] - from[0], to[1] - from[1]) || 1;
    return [-(to[1] - from[1]) / length, (to[0] - from[0]) / length];
  };
  const moved = ring.map((point, corner): Point => {
    const [ax, az] = inward(ring[(corner - 1 + ring.length) % ring.length]!, point);
    const [bx, bz] = inward(point, ring[(corner + 1) % ring.length]!);
    const reach = meters / Math.max(1 + ax * bx + az * bz, 0.3);
    return [point[0] + (ax + bx) * reach, point[1] + (az + bz) * reach];
  });
  const isSound = moved.every((point, corner) => {
    const next = (corner + 1) % ring.length;
    const before = [ring[next]![0] - ring[corner]![0], ring[next]![1] - ring[corner]![1]] as const;
    const after = [moved[next]![0] - point[0], moved[next]![1] - point[1]] as const;
    return before[0] * after[0] + before[1] * after[1] > 0;
  });
  return isSound && doubleArea(moved) > 0 ? moved : null;
}

/** Slopes that end in a small flat top, for houses with wings. False where there is no room. */
function addSkirtedRoof(mesh: Growing, ring: readonly Point[], body: Body): boolean {
  const depths = [0.24, 0.16, 0.1].map((share) => Math.sqrt(areaOf(ring)) * share);
  for (const depth of depths) {
    const upper = inset(ring, depth);
    if (!upper) continue;
    const top = body.height + depth * PITCH;
    ring.forEach(([x, z], corner) => {
      const next = (corner + 1) % ring.length;
      const slope: readonly Corner[] = [
        [x, body.height, z],
        [ring[next]![0], body.height, ring[next]![1]],
        [upper[next]![0], top, upper[next]![1]],
        [upper[corner]![0], top, upper[corner]![1]],
      ];
      addFace(mesh, slope, facingOf(slope), body, KIND.pitchedRoof);
    });
    addLevel(mesh, [upper], body, top, KIND.pitchedRoof);
    return true;
  }
  return false;
}

/** What stands on flat roofs. None of it is in the map data: it is decoration. */
const UNITS = { area: 240, lowest: 6, margin: 1.4 } as const;
const TANK = { lowest: 14, tallest: 90, share: 0.4, radius: 2.2, legs: 2.6, wall: 3.6, cap: 1.6 };
const TANK_SIDES = 8;
/** Where they may stand, as shares of the roof's half length and width. */
const UNIT_SPOTS: readonly Point[] = [
  [0.52, 0.4],
  [-0.5, -0.42],
  [-0.12, 0.5],
  [0.55, -0.45],
  [-0.55, 0.42],
];

function addBox(
  mesh: Growing,
  corners: readonly Point[],
  [foot, top]: readonly [number, number],
  body: Body,
  kind: number,
): void {
  corners.forEach(([x, z], corner) => {
    const [nextX, nextZ] = corners[(corner + 1) % corners.length]!;
    const length = Math.hypot(nextX - x, nextZ - z) || 1;
    addFace(
      mesh,
      [
        [x, foot, z],
        [nextX, foot, nextZ],
        [nextX, top, nextZ],
        [x, top, z],
      ],
      [(nextZ - z) / length, 0, -(nextX - x) / length],
      body,
      kind,
    );
  });
  addFace(
    mesh,
    corners.map(([x, z]) => [x, top, z]),
    [0, 1, 0],
    body,
    kind,
  );
}

function addTank(mesh: Growing, [x, z]: Point, floor: number, body: Body): void {
  const round = (radius: number) =>
    Array.from({ length: TANK_SIDES }, (_, side): Point => {
      const angle = (side / TANK_SIDES) * Math.PI * 2;
      return [x + Math.cos(angle) * radius, z + Math.sin(angle) * radius];
    });
  const foot = floor + TANK.legs;
  const top = foot + TANK.wall;
  addBox(mesh, round(TANK.radius * 0.5), [floor, foot], body, KIND.unit);
  addBox(mesh, round(TANK.radius), [foot, top], body, KIND.tank);
  const brim = round(TANK.radius * 1.12);
  brim.forEach(([ax, az], side) => {
    const [bx, bz] = brim[(side + 1) % brim.length]!;
    const slope: readonly Corner[] = [
      [ax, top, az],
      [bx, top, bz],
      [x, top + TANK.cap, z],
    ];
    addFace(mesh, slope, facingOf(slope), body, KIND.unit);
  });
}

/** Water tanks and air conditioners on roofs that are large enough, clear of their edges. */
function addUnits(
  mesh: Growing,
  [outline, ...yards]: readonly (readonly Point[])[],
  body: Body,
  floor: number,
): void {
  const area = areaOf(outline!);
  if (area < UNITS.area || body.height < UNITS.lowest) return;
  const { middle, along, long, short } = rectangleAround(outline!);
  const at = (u: number, v: number): Point => [
    middle[0] + along[0] * u - along[1] * v,
    middle[1] + along[1] * u + along[0] * v,
  ];
  const fits = (corners: readonly Point[]) =>
    corners.every(
      (corner) => isInside(corner, outline!) && !yards.some((yard) => isInside(corner, yard)),
    );
  const hasTank =
    body.height > TANK.lowest && body.height < TANK.tallest && (body.seed * 31) % 1 < TANK.share;
  const count = Math.min(UNIT_SPOTS.length, 1 + Math.floor(area / 900));
  UNIT_SPOTS.slice(0, count).forEach(([right, down], index) => {
    const [u, v] = [right * long, down * short];
    const [half, deep] = [1.6 + ((body.seed * 13 + index) % 1) * 1.8, 1.5];
    const box = (margin: number) => [
      at(u - half - margin, v - deep - margin),
      at(u + half + margin, v - deep - margin),
      at(u + half + margin, v + deep + margin),
      at(u - half - margin, v + deep + margin),
    ];
    if (!fits(box(UNITS.margin))) return;
    if (hasTank && index === 0) addTank(mesh, at(u, v), floor, body);
    else addBox(mesh, box(0), [floor, floor + 1.9], body, KIND.unit);
  });
}

/** The roof that suits a building's shape. One cut by the tile's edge keeps to a flat one. */
export function addRoof(
  mesh: Growing,
  building: { readonly rings: readonly (readonly Point[])[] },
  body: Body,
  isCut: boolean,
): void {
  const [outline, ...yards] = building.rings;
  const area = areaOf(outline!);
  const isHouse =
    !isCut &&
    !yards.length &&
    body.base === 0 &&
    body.height <= HOUSE.height &&
    area >= HOUSE.least &&
    area <= HOUSE.area &&
    outline!.length <= HOUSE.corners;
  if (isHouse) {
    const around = rectangleAround(outline!);
    if (area / (4 * around.long * around.short) >= FILLS) {
      addRidgedRoof(mesh, around, body);
      return;
    }
    if (addSkirtedRoof(mesh, outline!, body)) return;
  }
  const rim = body.height - body.base > PARAPET_M * 3 ? PARAPET_M : 0;
  addLevel(mesh, building.rings, body, body.height - rim, KIND.flatRoof);
  if (!isCut) addUnits(mesh, building.rings, body, body.height - rim);
}
