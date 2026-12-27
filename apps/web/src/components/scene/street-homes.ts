import {
  Color,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  Quaternion,
  Vector3,
  type BufferGeometry,
} from "three";
import { HOMES, LIT_PANES } from "@/components/home/block-story";
import { PANE_SIZE, panes, type Box, type Pane } from "@/components/home/iso";
import { assemble, bar, box, lump, post, slice, type Finishes, type Part } from "./street-kit";

// Where people live: six apartment buildings, each with its own brick, roof and front, and the
// house the trip starts from.

type Style = { readonly wall: string; readonly trim: string; readonly awning: string };
const STYLES: readonly Style[] = [
  { wall: "#8f5f55", trim: "#d9c7a8", awning: "#4fae9b" },
  { wall: "#c79a6b", trim: "#f0e2c6", awning: "#c2553f" },
  { wall: "#b05a45", trim: "#ecd9b8", awning: "#2f7f78" },
  { wall: "#6c8794", trim: "#dfe7e4", awning: "#ffb93b" },
  { wall: "#c98f4e", trim: "#f4e6c9", awning: "#c2553f" },
  { wall: "#8c6377", trim: "#ecd8cf", awning: "#ffb93b" },
];
/** The blocks beyond, so the city does not stop behind the corner. Nobody of the story lives there. */
const NEIGHBOURS: readonly Box[] = [
  { x: 412, y: -96, width: 96, depth: 84, height: 82 },
  { x: 318, y: -170, width: 72, depth: 92, height: 134 },
  { x: 540, y: -40, width: 90, depth: 96, height: 100 },
  { x: 50, y: -196, width: 108, depth: 96, height: 118 },
  { x: -160, y: 24, width: 86, depth: 104, height: 118 },
  { x: -76, y: -92, width: 96, depth: 90, height: 132 },
  { x: -140, y: 290, width: 82, depth: 96, height: 82 },
];
/** A brick building: which style it is built in, and what stands on its roof and front. */
export type Block = Box & {
  readonly style: number;
  readonly roof?: number;
  readonly hasFireEscape?: boolean;
  /** No shops, so no awnings either. */
  readonly isOnlyHomes?: boolean;
};
/** The homes of the story first, in its own order. */
export const BUILDINGS: readonly Block[] = [
  ...HOMES.map((home, index) => ({
    ...home,
    style: index,
    roof: index,
    hasFireEscape: index === 2,
  })),
  ...NEIGHBOURS.map((home, index) => ({
    ...home,
    style: ((index + HOMES.length) * 5 + 1) % STYLES.length,
  })),
];
/** Whose window this is, or -1 when nobody of the story lives behind it. */
const PEOPLE = BUILDINGS.map((home, index) =>
  panes(home).map((pane) =>
    LIT_PANES.findIndex(
      (lit) =>
        lit.home === index &&
        lit.pane.wall === pane.wall &&
        lit.pane.from === pane.from &&
        lit.pane.low === pane.low,
    ),
  ),
);
export const personAt = (home: number, pane: number) => PEOPLE[home]?.[pane] ?? -1;
/**
 * How far a window has come on in a view set in the evening, once `share` of the view has played.
 * Some are on from the start, and the others follow one by one.
 */
export function eveningWindow(building: number, pane: number, share: number): number {
  const kind = (building * 7 + pane * 5) % 11;
  if (kind > 5) return 0;
  const waits = kind < 3 ? 0 : (1 + ((building * 31 + pane * 17) % 23)) / 24;
  return waits ? 0.9 * Math.min(1, Math.max(0, (share - waits * 0.9) * 10)) : 0.9;
}
export const DARK_GLASS = new Color("#123244");
export const LIT_GLASS = new Color("#ffc45e").multiplyScalar(1.35);
export const RIPPLE_GLASS = new Color("#7fd6e6");
const ROOF = "#33474f";

/** Where a point of a wall stands: `along` runs with the wall, `out` away from it. */
const onWall = (home: Box, wall: Pane["wall"], along: number, y: number, out: number) =>
  wall === "near"
    ? ([along, y, home.y + home.depth + out] as const)
    : ([home.x + home.width + out, y, along] as const);
const wallBox = (
  home: Box,
  wall: Pane["wall"],
  [w, h, d]: readonly [number, number, number],
  [along, y, out]: readonly [number, number, number],
  color: string,
) => box(wall === "near" ? [w, h, d] : [d, h, w], onWall(home, wall, along, y, out), color);

/** The sill, frame and bars of one window, round its middle and facing z. Drawn once, used by all. */
function windowTrim(finishes: Finishes): BufferGeometry {
  const { width, height } = PANE_SIZE;
  const [side, foot] = [width / 2 + 0.4, -height / 2];
  const white = "#ffffff";
  const trim = assemble(
    [
      box([width + 3, 1.2, 1.8], [0, foot - 1.2, 0.45], white),
      box([width + 2, 1.3, 1.2], [0, -foot, 0.25], white),
      box([0.8, height, 0.9], [-side, foot, 0.15], white),
      box([0.8, height, 0.9], [side, foot, 0.15], white),
      box([0.5, height, 0.7], [0, foot, 0.15], white),
      box([width, 0.5, 0.7], [0, 0, 0.15], white),
    ],
    finishes,
  );
  return (trim.children[0] as Mesh).geometry;
}

function shell(home: Box, { wall, trim }: Style): readonly Part[] {
  const { x, y, width, depth, height } = home;
  const [cx, cz] = [x + width / 2, y + depth / 2];
  const dentils = (length: number, start: number, side: Pane["wall"]) =>
    Array.from({ length: Math.floor(length / 4) }, (_, index) =>
      wallBox(home, side, [1.8, 1.8, 1.6], [start + 2 + index * 4, height - 5.4, 0.6], trim),
    );
  return [
    box([width, height, depth], [cx, 0, cz], wall, { finish: "brick" }),
    box([width + 2, 4, depth + 2], [cx, 0, cz], trim, { bevel: 0.4 }),
    box([width + 5, 2.2, depth + 5], [cx, height - 3.6, cz], trim, { bevel: 0.6 }),
    box([width + 3, 1.2, depth + 3], [cx, height - 1.6, cz], trim, { bevel: 0.4 }),
    ...dentils(width, x, "near"),
    ...dentils(depth, y, "right"),
    // The parapet round a flat roof.
    ...[-1, 1].flatMap((side) => [
      box([width, 5, 2], [cx, height, cz + side * (depth / 2 - 1)], wall, { finish: "brick" }),
      box([2, 5, depth], [cx + side * (width / 2 - 1), height, cz], wall, { finish: "brick" }),
      box([width + 1, 1, 3], [cx, height + 5, cz + side * (depth / 2 - 1)], trim),
      box([3, 1, depth + 1], [cx + side * (width / 2 - 1), height + 5, cz], trim),
    ]),
    box([width - 4, 0.6, depth - 4], [cx, height, cz], ROOF),
  ];
}

function awnings(home: Box, { awning }: Style): readonly Part[] {
  const wall = "near";
  const count = Math.max(1, Math.floor(home.width / 34));
  return Array.from({ length: count }, (_, index) => {
    const span = home.width / count;
    const middle = home.x + span * (index + 0.5);
    const stripes = 8;
    const wide = (span - 8) / stripes;
    return Array.from({ length: stripes }, (_, stripe) => {
      const at = middle - (span - 8) / 2 + wide * (stripe + 0.5);
      const color = stripe % 2 ? "#f4ead6" : awning;
      const [px, py, pz] = onWall(home, wall, at, 20.6, 4.4);
      return [
        box([wide, 0.7, 10], [px, py, pz], color, { turn: [0.42, 0, 0] }),
        box([wide, 2, 0.6], [px, py - 3.9, pz + 4.4], color),
      ];
    }).flat();
  }).flat();
}

function fireEscape(home: Box): readonly Part[] {
  const iron = "#24363d";
  const front = home.y + home.depth;
  const [left, right] = [home.x + 34, home.x + 60];
  const floors = [42, 60, 78, 96].filter((y) => y < home.height - 12);
  return floors.flatMap((y, index) => {
    const [from, to] = index % 2 ? [right - 3, left + 3] : [left + 3, right - 3];
    return [
      box([right - left, 0.7, 7], [(left + right) / 2, y, front + 3.8], iron),
      bar([left, y + 6, front + 7], [right, y + 6, front + 7], 0.6, iron),
      ...[0, 0.2, 0.4, 0.6, 0.8, 1].map((share) => {
        const x = left + (right - left) * share;
        return bar([x, y, front + 7], [x, y + 6, front + 7], 0.45, iron);
      }),
      ...(index ? [bar([from, y - 18, front + 5], [to, y, front + 5], 1, iron)] : []),
    ];
  });
}

function waterTower(x: number, y: number, z: number): readonly Part[] {
  const legs = [-6, 6].flatMap((dx) =>
    [-6, 6].map((dz) =>
      bar([x + dx, y, z + dz], [x + dx * 0.8, y + 14, z + dz * 0.8], 1.1, "#39494d"),
    ),
  );
  return [
    ...legs,
    post([9, 9, 1], [x, y + 13.6, z], "#39494d"),
    post([8.6, 9, 17], [x, y + 14.4, z], "#94633f", { finish: "siding", sides: 20 }),
    ...[18, 23, 28].map((up) => post([9.2, 9.2, 0.7], [x, y + up, z], "#4a3a30", { sides: 20 })),
    post([0.4, 10.4, 8], [x, y + 31.4, z], "#4d6970", { sides: 20 }),
  ];
}

function rooftop(index: number, home: Box): readonly Part[] {
  const [cx, cz, top] = [home.x + home.width / 2, home.y + home.depth / 2, home.height + 0.6];
  const vent = (x: number, z: number) => [
    box([14, 8, 11], [x, top, z], "#90a4a9", { bevel: 0.6, finish: "metal" }),
    post([4, 4, 0.8], [x, top + 8, z], "#2a3d44"),
  ];
  const stairs = box([16, 13, 14], [cx - 18, top, cz - 10], STYLES[index]!.wall, {
    finish: "brick",
  });
  if (index === 0) return [...waterTower(cx + 14, top, cz), ...vent(cx - 24, cz + 10)];
  if (index === 1) return [...vent(cx, cz), post([0.4, 0.5, 26], [cx + 20, top, cz], "#90a4a9")];
  if (index === 2) return [...waterTower(cx - 18, top, cz - 8), ...vent(cx + 22, cz + 8)];
  if (index === 3) return [...vent(cx, cz + 14), ...vent(cx, cz - 14)];
  if (index === 4) return vent(cx, cz - 12);
  // A roof garden with a string of lights.
  const lights = Array.from({ length: 13 }, (_, at) => {
    const share = at / 12;
    const sag = Math.sin(share * Math.PI) * 4;
    return post([0.7, 0.7, 1.4], [home.x + 8 + share * 96, top + 17 - sag, cz + 20], "#ffd27d", {
      finish: "glow",
      sides: 8,
    });
  });
  return [
    stairs,
    ...lights,
    ...[8, 104].map((dx) =>
      bar([home.x + dx, top, cz + 20], [home.x + dx, top + 18, cz + 20], 0.8, "#4a3a30"),
    ),
    ...[14, 34, 54, 74, 94].flatMap((dx, at) => [
      box([15, 4, 7], [home.x + dx, top, cz + 21], "#8a5e3f", { finish: "siding" }),
      lump(4.6, [home.x + dx - 3, top + 6, cz + 21], "#3f9270", at),
      lump(4, [home.x + dx + 4, top + 5.6, cz + 21], "#62b183", at + 9),
    ]),
  ];
}

export type Homes = {
  readonly groups: readonly Group[];
  /** The windows of each building, in the order of `panes`. */
  readonly glass: readonly InstancedMesh[];
  /** Lights the windows: `lit` says how far each window of each building has come on, 0 to 1. */
  readonly light: (
    lit: (building: number, pane: number) => number,
    ripples: readonly number[],
  ) => void;
};

/** A pane's place on its building, turned to face out of the wall. */
function paneMatrix(home: Box, { wall, from, low }: Pane, pivot: Vector3): Matrix4 {
  const at = onWall(home, wall, from + PANE_SIZE.width / 2, low + PANE_SIZE.height / 2, 0.15);
  const turn = new Quaternion().setFromAxisAngle(
    new Vector3(0, 1, 0),
    wall === "near" ? 0 : Math.PI / 2,
  );
  return new Matrix4().compose(new Vector3(...at).sub(pivot), turn, new Vector3(1, 1, 1));
}

const RIPPLE_REACH = 170;

export function buildHomes(finishes: Finishes, blocks: readonly Block[] = BUILDINGS): Homes {
  const trim = windowTrim(finishes);
  const built = blocks.map((home) => {
    const style = STYLES[home.style]!;
    const pivot = new Vector3(home.x + home.width / 2, 0, home.y + home.depth / 2);
    const homePanes = panes(home);
    const parts = [
      ...shell(home, style),
      ...(home.isOnlyHomes ? [] : awnings(home, style)),
      ...(home.roof === undefined ? [] : rooftop(home.roof, home)),
      ...(home.hasFireEscape ? fireEscape(home) : []),
    ];
    const group = assemble(parts, finishes, pivot.toArray());
    const glass = new InstancedMesh(
      new PlaneGeometry(PANE_SIZE.width, PANE_SIZE.height),
      new MeshBasicMaterial({ toneMapped: false }),
      homePanes.length,
    );
    const frames = new InstancedMesh(trim, finishes.matte, homePanes.length);
    const trimColor = new Color(style.trim);
    homePanes.forEach((pane, at) => {
      const place = paneMatrix(home, pane, pivot);
      glass.setMatrixAt(at, place);
      frames.setMatrixAt(at, place);
      frames.setColorAt(at, trimColor);
      glass.setColorAt(at, DARK_GLASS);
    });
    group.add(glass, frames);
    return { group, glass, homePanes };
  });

  const color = new Color();
  return {
    groups: built.map(({ group }) => group),
    glass: built.map(({ glass }) => glass),
    light(lit, ripples) {
      built.forEach(({ glass, homePanes }, index) => {
        const ripple = ripples[index] ?? 0;
        homePanes.forEach(({ low }, at) => {
          color.copy(DARK_GLASS);
          // A click sends a cool wave up the building. A lit window shines through it.
          const distance = Math.abs(low - ripple * RIPPLE_REACH);
          if (ripple > 0) color.lerp(RIPPLE_GLASS, Math.max(0, 1 - distance / 24));
          color.lerp(LIT_GLASS, lit(index, at));
          glass.setColorAt(at, color);
        });
        glass.instanceColor!.needsUpdate = true;
      });
    },
  };
}

const HOUSE = {
  left: 88,
  right: 146,
  back: 370,
  front: 430,
  wall: 32,
  ridge: 58,
  middle: 400,
} as const;
export const CHIMNEY = { x: 104, y: 66, z: 385 } as const;
const CREAM = "#f3e7cf";
const FRONT_DOOR = "#e2654f";
const SHINGLE = "#4d6f7d";

function houseWindow(wall: Pane["wall"], along: number, y: number): readonly Part[] {
  const home: Box = { x: HOUSE.left, y: HOUSE.back, width: 58, depth: 60, height: HOUSE.wall };
  const piece = (
    size: readonly [number, number, number],
    at: readonly [number, number, number],
    color: string,
  ) => wallBox(home, wall, size, at, color);
  return [
    piece([10, 13, 0.8], [along, y - 1, 0.2], "#ffffff"),
    { ...piece([8, 11, 0.8], [along, y, 0.4], "#ffc867"), finish: "glow" as const },
    piece([0.6, 11, 1], [along, y, 0.5], "#ffffff"),
    piece([8, 0.6, 1], [along, y + 5.4, 0.5], "#ffffff"),
    piece([3, 12, 0.9], [along - 6.8, y - 0.5, 0.4], "#2f7f78"),
    piece([3, 12, 0.9], [along + 6.8, y - 0.5, 0.4], "#2f7f78"),
    piece([12, 2.6, 3], [along, y - 4, 1.4], "#8a5e3f"),
    ...[-4, 0, 4].map((dx, at) =>
      lump(
        1.9,
        onWall(home, wall, along + dx, y - 0.6, 1.8),
        ["#ff8b78", "#ffb93b", "#5fb585"][at]!,
        at,
      ),
    ),
  ];
}

/** The gabled house where the trip starts: porch, step-free path, chimney and picket fence. */
export function buildHouse(finishes: Finishes): Group {
  const { left, right, back, front, wall, ridge, middle } = HOUSE;
  const [cx, half] = [(left + right) / 2, (front - back) / 2];
  const gable = [
    [-half, 0],
    [half, 0],
    [half, wall],
    [0, ridge],
    [-half, wall],
  ] as const;
  const slope = Math.atan2(ridge - wall, half);
  const roofs = [-1, 1].flatMap((side) =>
    // Courses of shingles, each a little proud of the one above it.
    [0, 1, 2, 3, 4, 5, 6].map((course) => {
      const share = (course + 0.5) / 7;
      const reach = half + 5;
      const drop = (ridge - wall) * (reach / half);
      return box(
        [right - left + 9, 1.3, Math.hypot(reach, drop) / 7 + 1.6],
        [cx, ridge + 0.8 - share * drop, middle + side * share * reach],
        course % 2 ? SHINGLE : "#466573",
        { turn: [side * (slope + 0.05), 0, 0], bevel: 0.3 },
      );
    }),
  );
  const pickets = [
    ...Array.from({ length: 7 }, (_, index) => [163, 372 + index * 3] as const),
    ...Array.from({ length: 7 }, (_, index) => [163, 412 + index * 3] as const),
  ];
  const parts: readonly Part[] = [
    slice(gable, right - left, [left, 0, middle], CREAM, {
      finish: "siding",
      turn: [0, Math.PI / 2, 0],
    }),
    ...roofs,
    box([right - left + 3, 3, front - back + 3], [cx, 0, middle], "#8d8478", { finish: "stone" }),
    // Porch roof, posts, door and light.
    box([17, 1.4, 30], [right + 7.4, 27, middle], SHINGLE, { turn: [0, 0, -0.16], bevel: 0.4 }),
    ...[-13, 13].map((dz) =>
      box([1.8, 26, 1.8], [right + 13, 0, middle + dz], "#ffffff", { bevel: 0.3 }),
    ),
    box([1, 23, 12], [right + 0.4, 0.4, middle], "#ffffff"),
    box([1, 21, 9.4], [right + 0.7, 0.6, middle], "#ffd993", { finish: "glow" }),
    // The door itself stands open.
    box([9, 21, 0.9], [right + 5, 0.6, middle - 5], FRONT_DOOR, { turn: [0, 0.2, 0], bevel: 0.2 }),
    box([26, 0.5, 13], [right + 13, 0.1, middle - 2], "#c9bda8", { finish: "stone" }),
    ...houseWindow("right", back + 12, 10),
    ...houseWindow("right", front - 11, 10),
    ...houseWindow("near", left + 14, 10),
    ...houseWindow("near", left + 42, 10),
    post([4.6, 4.6, 1.2], [right + 0.2, 45, middle], "#ffffff", {
      turn: [0, 0, -Math.PI / 2],
      sides: 20,
    }),
    post([3.5, 3.5, 1.2], [right + 0.6, 45, middle], "#ffc867", {
      turn: [0, 0, -Math.PI / 2],
      sides: 20,
      finish: "glow",
    }),
    box([9, 32, 9], [CHIMNEY.x, 34, CHIMNEY.z], "#a5543f", { finish: "brick" }),
    box([11, 2, 11], [CHIMNEY.x, 65, CHIMNEY.z], CREAM, { bevel: 0.4 }),
    ...pickets.flatMap(([x, z]) => [
      box([0.8, 7, 1.7], [x, 0, z], "#ffffff"),
      post([0.1, 1.1, 1.6], [x, 7, z], "#ffffff", { sides: 4 }),
    ]),
    ...[381, 421].flatMap((z) => [2.4, 5].map((y) => box([0.7, 0.9, 22], [163, y, z], "#ffffff"))),
    ...[374, 384, 418, 427].map((z, at) =>
      lump(5, [153, 3.4, z], at % 2 ? "#4c9f78" : "#37836a", at),
    ),
    // The mailbox.
    box([1, 8, 1], [167, 0, 409], "#6b4526"),
    box([3.4, 3.4, 6], [167, 8, 409], "#5d8fd1", { bevel: 1 }),
    box([0.5, 3, 1], [169, 10, 411], FRONT_DOOR),
  ];
  return assemble(parts, finishes, [cx, 0, middle]);
}
