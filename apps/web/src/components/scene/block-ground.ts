import { Vector3 } from "three";
import { TILE, BLOCKS } from "@/components/planner/intersection";
import { seededRandom } from "@/lib/random";
import { ball, bar, box, lump, post, type At, type Part } from "./street-kit";

// The ground of the planner's intersection: a block of street cut out of the city, with what lies
// under it showing on the two sides that face the reader.

/** The planner measures its street in the units of its drawing. The models are this much smaller. */
export const K = 4 / 7;
/** How far the street lies below the sidewalks. */
export const CURB = 4;
export const atX = (x: number) => (x - TILE.width / 2) * K;
export const atZ = (y: number) => (y - TILE.depth / 2) * K;
/** How deep the block is cut. */
const DEPTH = 27;
const [PAVING, CURBSTONE, ASPHALT] = ["#6f8589", "#a3b3b3", "#2a3a43"];
const [GRASS, PAINT, SOIL] = ["#2f6e53", "#dfe8e4", "#4a3529"];
const [SUBGRADE, GRAVEL, CLAY] = ["#1d2a31", "#8d8478", "#7d5136"];
const [WATER, SEWER, GAS] = ["#3f8fc0", "#b8623f", "#ffb93b"];

export type Rect = readonly [left: number, top: number, right: number, bottom: number];
/** The sidewalks, without the squares that ramps are cut into. */
const SIDEWALKS: readonly Rect[] = [
  [0, 0, 132, 120],
  [132, 0, 180, 20],
  [132, 68, 180, 72],
  [316, 0, 440, 120],
  [268, 0, 316, 20],
  [268, 68, 316, 72],
  [0, 184, 116, 248],
  [332, 184, 440, 248],
  [0, 312, 132, 440],
  [132, 360, 180, 364],
  [132, 412, 180, 440],
  [316, 312, 440, 440],
  [268, 360, 316, 364],
  [268, 412, 316, 440],
];
export const LAWNS: readonly Rect[] = [
  [10, 196, 100, 236],
  [346, 196, 430, 236],
  [330, 326, 430, 430],
];

export const isStreet = (x: number, y: number) =>
  x > 0 &&
  y > 0 &&
  x < TILE.width &&
  y < TILE.depth &&
  !BLOCKS.some(
    (block) => x > block.x && x < block.x + block.width && y > block.y && y < block.y + block.depth,
  );

/** A flat piece over `rect`, `high` above its foot at `low`. */
const slab = (
  [left, top, right, bottom]: Rect,
  low: number,
  high: number,
  color: string,
  look: Parameters<typeof box>[3] = {},
): Part =>
  box(
    [(right - left) * K, high, (bottom - top) * K],
    [atX((left + right) / 2), low, atZ((top + bottom) / 2)],
    color,
    look,
  );

/** The light stones along every side of a sidewalk that meets the street. */
function curbstones([left, top, right, bottom]: Rect): readonly Part[] {
  // They stand a little proud of the sidewalk, or the two would fight over the same pixels.
  const [middleX, middleY, wide, proud] = [(left + right) / 2, (top + bottom) / 2, 5, 0.4];
  const sides: readonly (readonly [number, number, Rect])[] = [
    [left - 1, middleY, [left - proud, top, left + wide, bottom]],
    [right + 1, middleY, [right - wide, top, right + proud, bottom]],
    [middleX, top - 1, [left, top - proud, right, top + wide]],
    [middleX, bottom + 1, [left, bottom - wide, right, bottom + proud]],
  ];
  return sides
    .filter(([x, y]) => isStreet(x, y))
    .map(([, , stone]) => slab(stone, -CURB, CURB + 0.06, CURBSTONE));
}

const every = (from: number, to: number, step: number) =>
  Array.from({ length: Math.floor((to - from) / step) + 1 }, (_, index) => from + index * step);

function paint(): readonly Part[] {
  const line = (rect: Rect) => slab(rect, -CURB, 0.25, PAINT);
  return [
    ...[156, 292].flatMap((x) =>
      [126, 254].flatMap((top) =>
        every(top, top + 50, 11.4).map((y) => line([x - 15, y, x + 15, y + 6])),
      ),
    ),
    ...[44, 388].flatMap((y) => every(187, 260, 12.4).map((x) => line([x, y - 15, x + 6, y + 15]))),
    ...[82, 126, 326, 350].map((y) => line([222.5, y, 225.5, y + 16])),
    // Where cars wait, on the side they come from.
    line([134, 252, 137, 308]),
    line([312, 124, 315, 180]),
    ...[
      [226, 214],
      [212, 96],
    ].flatMap(([x, y]) => [
      post([4.6, 4.6, 0.3], [atX(x!), -CURB, atZ(y!)], "#3d525b", { sides: 24, finish: "metal" }),
      post([3.6, 3.6, 0.4], [atX(x!), -CURB, atZ(y!)], "#31444c", { sides: 24 }),
    ]),
  ];
}

/** A round pipe that shows where the block is cut: end on, or lying along the cut. */
function pipes(): readonly Part[] {
  const [side, front] = [atX(TILE.width), atZ(TILE.depth)];
  const end = (at: At, isSide: boolean, radius: number, color: string) => {
    const turn: At = isSide ? [0, 0, -Math.PI / 2] : [Math.PI / 2, 0, 0];
    const out = (far: number): At =>
      isSide ? [at[0] + far, at[1], at[2]] : [at[0], at[1], at[2] + far];
    return [
      post([radius, radius, 6], out(-4.6), color, { turn, sides: 24 }),
      post([radius * 0.72, radius * 0.72, 1], out(0.6), "#0d1a1f", { turn, sides: 24 }),
    ];
  };
  const along = (from: At, to: At, wide: number, color: string) => {
    const [a, b] = [new Vector3(...from), new Vector3(...to)];
    const joints = Math.round(a.distanceTo(b) / 30);
    return [
      bar(from, to, wide, color),
      ...Array.from({ length: joints }, (_, index) => {
        const point = a.clone().lerp(b, (index + 0.5) / joints);
        const step = b.clone().sub(a).setLength(1.3);
        return bar(point.toArray(), point.clone().add(step).toArray(), wide * 1.35, color);
      }),
    ];
  };
  return [
    // The water main lies along the front, turns the corner, and rises to the hydrant.
    ...along([atX(26), -13, front + 0.4], [side - 1, -13, front + 0.4], 4.4, WATER),
    ...along([side + 0.4, -13, front - 1], [side + 0.4, -13, atZ(150)], 4.4, WATER),
    ball(2.9, [side, -13, front], WATER),
    bar([atX(286), -13, front + 0.4], [atX(286), -1, front + 0.4], 2.4, WATER),
    ...along([side + 0.3, -9.4, atZ(8)], [side + 0.3, -9.4, atZ(118)], 1.7, GAS),
    ...end([atX(224), -19, front], false, 5.2, SEWER),
    ...end([side, -19, atZ(216)], true, 5.2, SEWER),
  ];
}

/** The layers under the street, and the stones and roots in them. */
function underground(): readonly Part[] {
  const whole: Rect = [0, 0, TILE.width, TILE.depth];
  const random = seededRandom(23);
  const [side, front] = [atX(TILE.width), atZ(TILE.depth)];
  const stones = Array.from({ length: 58 }, (_, index) => {
    const along = (random() - 0.5) * TILE.width * K * 0.97;
    const low = index % 3 ? -9.2 - random() * 1.6 : -17 - random() * 11;
    const at: At = index % 2 ? [along, low, front - 1] : [side - 1, low, along];
    return lump(
      index % 3 ? 1.2 + random() * 0.6 : 1.5 + random() * 1.1,
      at,
      ["#86766a", "#a69c8e", "#b8ad9d"][index % 3]!,
      index,
    );
  });
  const root = (x: number, y: number, z: number, dx: number, dz: number) => [
    bar([x, y, z], [x + dx, y - 5, z + dz], 1.3, "#8a6142"),
    bar([x + dx, y - 5, z + dz], [x + dx * 0.6, y - 10, z + dz * 0.6], 0.9, "#8a6142"),
    bar([x + dx, y - 5, z + dz], [x + dx * 2.2, y - 8, z + dz * 2.2], 0.8, "#8a6142"),
  ];
  return [
    slab(whole, -CURB - 3.6, 3.6, ASPHALT),
    slab(whole, -CURB - 4.6, 1, SUBGRADE),
    slab(whole, -CURB - 7.8, 3.2, GRAVEL, { finish: "stone" }),
    slab(whole, -CURB - 15, 7.2, CLAY),
    slab(whole, -CURB - DEPTH + 4, DEPTH - 19, SOIL),
    ...stones,
    ...pipes(),
    ...[352, 384, 414].flatMap((at, index) => [
      ...root(atX(at), -8, front + 0.1, index % 2 ? 3 : -3, 0),
      ...root(side + 0.1, -8, atZ(at), 0, index % 2 ? -3 : 3),
    ]),
  ];
}

export function blockGround(): readonly Part[] {
  return [
    ...underground(),
    ...SIDEWALKS.flatMap((rect) => [
      slab(rect, -CURB, CURB, PAVING, { finish: "paving" }),
      ...curbstones(rect),
    ]),
    ...paint(),
    ...LAWNS.map((rect) => slab(rect, 0, 0.6, GRASS, { bevel: 0.2 })),
  ];
}
