import type { Object3D } from "three";
import {
  assemble,
  ball,
  bar,
  box,
  lump,
  post,
  slice,
  type Finishes,
  type Part,
} from "@/components/scene/street-kit";
import type { Shoot } from "./studio";

// One landmark of each city with a card on the home page, small enough to know by its outline.
// Freely simplified: the outline and the colours, not the measures.

const [STONE, WHITE, STEEL, GLASS] = ["#d9d6c8", "#eef3ee", "#c9d6d8", "#2b4a5a"];
const [GRASS, SAND, WATER, BRICK] = ["#2f7a5a", "#c9bda8", "#2f8ba3", "#a5533f"];
const [LAMP, TEAL, YELLOW, RED] = ["#ffd58a", "#3f9c94", "#ffc23b", "#e2654f"];

const around = (count: number, radius: number, from = 0) =>
  Array.from({ length: count }, (_, index) => {
    const angle = from + (index / count) * Math.PI * 2;
    return [Math.cos(angle) * radius, Math.sin(angle) * radius, angle] as const;
  });
const steps = (count: number) => Array.from({ length: count }, (_, index) => index);

/** The round plate every landmark stands on, like a piece of a game. */
const plate = (color: string): readonly Part[] => [
  post([42, 40, 3], [0, -5, 0], "#17404f", { sides: 48 }),
  post([40, 41, 2.4], [0, -2.4, 0], color, { sides: 48 }),
];
const tree = (x: number, z: number, size = 1): readonly Part[] => [
  post([0.5 * size, 0.8 * size, 5 * size], [x, 0, z], "#6d4c38", { sides: 7 }),
  lump(4 * size, [x, 7.5 * size, z], "#4c9f78", Math.round(x + z)),
];
/** Lit windows in rows on the two sides of a tower that face the camera. */
const windows = (
  wide: number,
  [low, high]: readonly [number, number],
  [x, z]: readonly [number, number] = [0, 0],
  gap = 5,
): readonly Part[] =>
  steps(Math.floor((high - low) / gap)).flatMap((row) =>
    steps(Math.max(1, Math.floor(wide / 3.4))).flatMap((column) => {
      const along = (column + 0.5) * 3.4 - (Math.floor(wide / 3.4) * 3.4) / 2;
      const color = (row * 3 + column * 5) % 7 < 3 ? LAMP : GLASS;
      const finish = color === LAMP ? "glow" : "matte";
      const y = low + row * gap;
      return [
        box([1.7, 2.6, 0.5], [x + along, y, z + wide / 2], color, { finish }),
        box([0.5, 2.6, 1.7], [x + wide / 2, y, z + along], color, { finish }),
      ];
    }),
  );

/** The Washington Monument and its ring of flags. */
const dc: readonly Part[] = [
  ...plate(GRASS),
  post([15, 16, 0.8], [0, 0, 0], STONE, { sides: 40 }),
  post([3.6, 5.4, 70], [0, 0.6, 0], WHITE, {
    sides: 4,
    turn: [0, Math.PI / 4, 0],
    finish: "stone",
  }),
  post([0.1, 3.6, 7], [0, 70.6, 0], WHITE, {
    sides: 4,
    turn: [0, Math.PI / 4, 0],
    finish: "stone",
  }),
  ...around(16, 14).flatMap(([x, z]) => [
    post([0.25, 0.3, 9], [x, 0.6, z], STEEL),
    box([3.4, 2, 0.4], [x + 1.8, 7.2, z], RED),
  ]),
  ...tree(-27, 8, 1.3),
  ...tree(27, -10, 1.3),
  ...tree(-20, -22, 1.2),
];

/** The Space Needle. */
const seattle: readonly Part[] = [
  ...plate(GRASS),
  post([10, 12, 2], [0, 0, 0], STONE, { sides: 32 }),
  ...around(3, 1, 0.5).flatMap(([x, z]) => [
    bar([x * 11, 0, z * 11], [x * 2.6, 38, z * 2.6], 2.1, WHITE),
    bar([x * 2.6, 38, z * 2.6], [x * 6.5, 60, z * 6.5], 1.8, WHITE),
  ]),
  post([1.8, 1.8, 58], [0, 0, 0], STEEL),
  post([15, 7, 3.4], [0, 58, 0], WHITE, { sides: 40 }),
  post([14.2, 14.2, 2.2], [0, 61.2, 0], LAMP, { sides: 40, finish: "glow" }),
  post([12, 17, 1.6], [0, 63.2, 0], WHITE, { sides: 40 }),
  post([5, 11, 3], [0, 64.8, 0], "#f0a14b", { sides: 40 }),
  post([0.3, 1.2, 15], [0, 67.4, 0], WHITE),
  ...tree(-25, 10, 1.4),
  ...tree(24, 14, 1.2),
  ...tree(10, -26, 1.4),
];

/** The church of Mission San José: thick white walls, a tiled roof and a low bell tower. */
const fremont: readonly Part[] = [
  ...plate("#8f9a58"),
  box([24, 22, 46], [2, 0, -4], WHITE, { finish: "stone", bevel: 0.5 }),
  slice(
    [
      [-14, 22],
      [14, 22],
      [0, 33],
    ],
    48,
    [2, 0, -28],
    "#c2623f",
  ),
  slice(
    [
      [-12, 22],
      [12, 22],
      [0, 31.6],
    ],
    1,
    [2, 0, 19.4],
    WHITE,
  ),
  box([7, 12, 1], [2, 0, 19.4], "#6d4c38"),
  box([9, 1.4, 1.6], [2, 12, 19.4], STONE),
  box([4, 5, 1], [2, 17, 19.4], GLASS),
  box([13, 25, 13], [-17, 0, 12], WHITE, { finish: "stone", bevel: 0.5 }),
  box([5, 6.4, 13.6], [-17, 16, 12], "#22363e"),
  box([13.6, 6.4, 5], [-17, 16, 12], "#22363e"),
  ball(2, [-17, 19, 18], "#c9962f"),
  post([0.4, 10.4, 6], [-17, 25, 12], "#c2623f", { sides: 4, turn: [0, Math.PI / 4, 0] }),
  box([0.8, 6, 0.8], [2, 32, 18], "#6d4c38"),
  box([3.6, 0.8, 0.8], [2, 35, 18], "#6d4c38"),
  ...tree(27, 14, 1.3),
  ...tree(-30, -8, 1.3),
];

const willis: readonly (readonly [x: number, z: number, high: number])[] = [
  [-1, -1, 56],
  [0, -1, 72],
  [1, -1, 48],
  [-1, 0, 72],
  [0, 0, 80],
  [1, 0, 62],
  [-1, 1, 48],
  [0, 1, 62],
  [1, 1, 40],
];
/** Willis Tower, nine tubes of different heights, by the river. */
const chicago: readonly Part[] = [
  ...plate(SAND),
  box([56, 0.6, 8], [0, 0, 23], WATER, { finish: "metal" }),
  ...willis.flatMap(([x, z, high]) => [
    box([8, high, 8], [x * 8.2, 0, z * 8.2 - 6], "#30474f", { bevel: 0.3 }),
    box([8.3, 2, 8.3], [x * 8.2, high - 6, z * 8.2 - 6], "#16262d"),
    ...windows(8, [4, high - 8], [x * 8.2, z * 8.2 - 6], 5.4),
  ]),
  ...[-3, 3].map((x) => post([0.4, 0.8, 18], [x, 80, -6], WHITE)),
  box([13, 24, 13], [-26, 0, -4], "#8f5f55", { bevel: 0.3 }),
  ...windows(13, [4, 22], [-26, -4]),
  box([12, 32, 12], [25, 0, -10], TEAL, { bevel: 0.3 }),
  ...windows(12, [4, 30], [25, -10]),
];

/** The LeVeque Tower: a square shaft that steps back to a many-sided crown. */
const columbus: readonly Part[] = [
  ...plate(SAND),
  box([44, 14, 24], [0, 0, -4], STONE, { finish: "stone", bevel: 0.5 }),
  ...steps(9).map((index) =>
    box([2.2, 7, 0.6], [index * 4.6 - 18.4, 3, 8.2], index % 2 ? GLASS : LAMP, {
      finish: index % 2 ? "matte" : "glow",
    }),
  ),
  box([20, 52, 20], [0, 0, -4], STONE, { finish: "stone", bevel: 0.6 }),
  ...windows(20, [18, 50], [0, -4], 5),
  ...[-1, 1].flatMap((x) =>
    [-1, 1].map((z) => box([5, 6, 5], [x * 7.5, 52, z * 7.5 - 4], WHITE, { bevel: 0.6 })),
  ),
  post([8, 8.4, 14], [0, 52, -4], STONE, { sides: 8, finish: "stone" }),
  ...around(8, 7.8, Math.PI / 8).map(([x, z]) =>
    box([1.4, 8, 1.4], [x, 54, z - 4], LAMP, { finish: "glow" }),
  ),
  post([5.4, 6.4, 6], [0, 66, -4], WHITE, { sides: 8 }),
  post([0.4, 5, 7], [0, 72, -4], "#c9962f", { sides: 8 }),
  ...tree(-28, 16, 1.2),
  ...tree(28, 16, 1.2),
];

/** The Great Falls of the Passaic River, and the footbridge over them. */
const paterson: readonly Part[] = [
  ...plate(GRASS),
  box([24, 27, 34], [-22, 0, -8], "#6b4a3c", { finish: "stone", bevel: 1.6 }),
  box([22, 27, 34], [23, 0, -8], "#75523f", { finish: "stone", bevel: 1.6 }),
  box([25, 1.6, 35], [-22, 26.6, -8], GRASS, { bevel: 0.6 }),
  box([23, 1.6, 35], [23, 26.6, -8], GRASS, { bevel: 0.6 }),
  box([24, 24, 8], [1, 0, -20], "#5b3f34", { finish: "stone" }),
  box([23, 1, 10], [1, 24, -20], WATER, { finish: "metal" }),
  ...steps(9).map((index) =>
    box(
      [2.2, 25, 1.4 + (index % 3) * 0.7],
      [index * 2.5 - 9, 0, -15.6],
      index % 2 ? WHITE : "#a9dbe6",
    ),
  ),
  box([25, 1, 42], [1, 0, 7], WATER, { finish: "metal", bevel: 0.3 }),
  ...steps(8).map((index) =>
    lump(2.6, [index * 2.9 - 9, 1.4, -12.6 + (index % 2) * 2], WHITE, index),
  ),
  bar([-13, 30, 2], [15, 30, 2], 1.5, "#2c5c50"),
  bar([-13, 33.6, 2], [15, 33.6, 2], 0.8, "#2c5c50"),
  ...steps(8).map((index) =>
    bar([index * 4 - 13, 30, 2], [index * 4 - 13, 33.6, 2], 0.6, "#2c5c50"),
  ),
  ...steps(6).map((index) => {
    const arch = (at: number) => [at * 4.7 - 13, 21 + Math.sin((at / 6) * Math.PI) * 8, 2] as const;
    return bar(arch(index), arch(index + 1), 1.2, "#2c5c50");
  }),
  ...[
    [-27, -14, 1.3],
    [-29, 2, 1],
    [28, -16, 1.3],
    [26, 1, 1],
  ].map(([x, z, size]) => lump(4 * size!, [x!, 27 + 4 * size!, z!], "#4c9f78", x!)),
];

/** One of the yellow bridges over the Allegheny, with towers behind it. */
const pittsburgh: readonly Part[] = [
  ...plate(WATER),
  box([13, 3, 38], [-28, 0, 0], GRASS, {
    bevel: 1,
  }),
  box([13, 3, 38], [28, 0, 0], GRASS, { bevel: 1 }),
  box([72, 2, 9], [0, 11, 8], "#3b4a50"),
  ...[-1, 1].flatMap((side) => {
    const z = 8 + side * 5.4;
    const cable = (at: number) => 15 + (at / 4) ** 2 * 19;
    return [
      box([72, 2.6, 1.3], [0, 11, z], YELLOW),
      ...[-18, 18].map((x) => box([3, 37, 2.4], [x, 0, z], YELLOW, { bevel: 0.5 })),
      ...steps(8).map((index) => {
        const [from, to] = [index - 4, index - 3];
        return bar([from * 4.5, cable(from), z], [to * 4.5, cable(to), z], 1.3, YELLOW);
      }),
      ...steps(7).map((index) =>
        bar([(index - 3) * 4.5, 13, z], [(index - 3) * 4.5, cable(index - 3), z], 0.6, YELLOW),
      ),
      ...[-1, 1].flatMap((end) => [
        bar([end * 18, 34, z], [end * 35, 14, z], 1.3, YELLOW),
        ...[22.4, 26.8, 31].map((x) =>
          bar([end * x, 13, z], [end * x, 34 - ((x - 18) / 17) * 20, z], 0.6, YELLOW),
        ),
      ]),
    ];
  }),
  ...[-18, 18].map((x) => box([3, 2.4, 12], [x, 32, 8], YELLOW, { bevel: 0.5 })),
  box([11, 46, 11], [-13, 0, -21], "#30474f", { bevel: 0.3 }),
  ...windows(11, [6, 44], [-13, -21]),
  box([12, 58, 12], [3, 0, -24], "#5c7f8c", { bevel: 0.3 }),
  ...windows(12, [6, 56], [3, -24]),
  post([0.3, 8, 10], [3, 58, -24], "#5c7f8c", { sides: 4, turn: [0, Math.PI / 4, 0] }),
  box([10, 34, 10], [18, 0, -19], "#8f5f55", { bevel: 0.3 }),
  ...windows(10, [6, 32], [18, -19]),
];

/** The Gateway Arch, by the river. */
const stLouis: readonly Part[] = [
  ...plate(GRASS),
  box([50, 0.8, 9], [0, 0, 26], WATER, { finish: "metal" }),
  ...steps(28).map((index) => {
    // Close to the catenary it is built on.
    const point = (at: number) => {
      const x = (at / 14 - 1) * 30;
      return [x, 74 - 74 * ((Math.cosh(x / 11.6) - 1) / (Math.cosh(30 / 11.6) - 1)), 0] as const;
    };
    const share = Math.abs(index + 0.5 - 14) / 14;
    return bar(point(index), point(index + 1), 2.6 + share * 3, "#dfe9ec", { finish: "metal" });
  }),
  box([15, 11, 11], [0, 0, -18], STONE, { finish: "stone", bevel: 0.4 }),
  post([5, 5.6, 5], [0, 11, -18], STONE, { sides: 20 }),
  ball(5, [0, 16, -18], "#5aa394"),
  post([0.3, 0.8, 5], [0, 20.4, -18], "#5aa394"),
  ...tree(-14, 12, 1.2),
  ...tree(14, 12, 1.2),
];

/** The Teaneck Armory: a long brick drill hall with a tower at each end of its front. */
const teaneck: readonly Part[] = [
  ...plate(GRASS),
  box([52, 17, 34], [0, 0, -8], BRICK, { finish: "brick" }),
  slice(
    [
      [-25, 17],
      [25, 17],
      [15, 27],
      [-15, 27],
    ],
    33,
    [0, 0, -25],
    "#4a5c62",
  ),
  box([53, 1.2, 1.6], [0, 17, 9], STONE),
  ...[-22, 22].flatMap((x) => [
    box([13, 27, 13], [x, 0, 8], BRICK, { finish: "brick" }),
    box([14, 1.6, 14], [x, 25, 8], STONE, { bevel: 0.3 }),
    ...[8, 17].map((y) => box([3, 5, 0.6], [x, y, 14.6], LAMP, { finish: "glow" })),
  ]),
  box([13, 21, 5], [0, 0, 9], BRICK, { finish: "brick" }),
  box([14, 1.4, 6], [0, 21, 9], STONE),
  box([8, 10, 1], [0, 0, 11.4], "#22363e"),
  box([10, 1.6, 1.6], [0, 10, 11.4], STONE),
  ...[-13, -9.4, 9.4, 13].map((x) => box([2.2, 6, 0.6], [x, 6, 9.2], LAMP, { finish: "glow" })),
  post([0.3, 0.4, 14], [0, 22, 9], STEEL),
  box([5, 3, 0.4], [2.6, 32, 9], RED),
  ...tree(-31, 20, 1.1),
  ...tree(31, 19, 1.1),
];

const LANDMARKS: Readonly<Record<string, readonly Part[]>> = {
  dc,
  seattle,
  fremont,
  chicago,
  columbus,
  paterson,
  pittsburgh,
  "st-louis": stLouis,
  teaneck,
};
const stand = (parts: readonly Part[], finishes: Finishes): Object3D => assemble(parts, finishes);

export const CITIES: Readonly<Record<string, Shoot>> = Object.fromEntries(
  Object.entries(LANDMARKS).map(([slug, parts]) => [
    `city-${slug}`,
    {
      width: 420,
      height: 420,
      night: 0.15,
      // The falls are seen from straight ahead, between their cliffs.
      view: { angle: slug === "paterson" ? 0.12 : 0.55, elevation: 0.34, margin: 0.02 },
      build: ({ finishes }) => ({ all: stand(parts, finishes) }),
    },
  ]),
);
