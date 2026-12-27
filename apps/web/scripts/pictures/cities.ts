import type { Object3D } from "three";
import * as landmarks from "@/components/scene/landmarks";
import {
  assemble,
  ball,
  bar,
  box,
  lump,
  post,
  type Finishes,
  type Part,
} from "@/components/scene/street-kit";
import type { Shoot } from "./studio";

// The landmark of each city with a card on the home page, on a plate with a little of what is
// around it.

const { GRASS, SAND, STONE, TEAL, WATER, WHITE, steps, windows } = landmarks;
const CEDAR = "#2f6b52";

/** The round plate every landmark stands on, like a piece of a game. */
const plate = (color: string): readonly Part[] => [
  post([42, 40, 3], [0, -5, 0], "#17404f", { sides: 48 }),
  post([40, 41, 2.4], [0, -2.4, 0], color, { sides: 48 }),
];
const tree = (x: number, z: number, size = 1): readonly Part[] => [
  post([0.5 * size, 0.8 * size, 5 * size], [x, 0, z], "#6d4c38", { sides: 7 }),
  lump(4 * size, [x, 7.5 * size, z], "#4c9f78", Math.round(x + z)),
];
const dc: readonly Part[] = [
  ...landmarks.dc,
  ...plate(GRASS),
  ...tree(-27, 8, 1.3),
  ...tree(27, -10, 1.3),
  ...tree(-20, -22, 1.2),
];

const seattle: readonly Part[] = [
  ...landmarks.seattle,
  ...plate(GRASS),
  ...tree(-25, 10, 1.4),
  ...tree(24, 14, 1.2),
  ...tree(10, -26, 1.4),
];

const fremont: readonly Part[] = [
  ...landmarks.fremont,
  ...plate(GRASS),
  box([9, 0.5, 17], [0, 0, 29], SAND),
  // Hedges by the path, and the garden's trees.
  ...[-13.5, 14.5].map((x) => box([15, 3, 3], [x, 0, 24.4], CEDAR, { bevel: 1.2 })),
  ...tree(-29, 20, 1.2),
  ...tree(29, 21, 1.1),
];

const chicago: readonly Part[] = [
  ...landmarks.chicago,
  ...plate(SAND),
  box([56, 0.6, 8], [0, 0, 23], WATER, { finish: "metal" }),
  box([13, 24, 13], [-26, 0, -4], "#8f5f55", { bevel: 0.3 }),
  ...windows(13, [4, 22], [-26, -4]),
  box([12, 32, 12], [25, 0, -10], TEAL, { bevel: 0.3 }),
  ...windows(12, [4, 30], [25, -10]),
];

const columbus: readonly Part[] = [
  ...landmarks.columbus,
  ...plate(SAND),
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

/** Its road runs above the water, with towers behind it. */
const pittsburgh: readonly Part[] = [
  ...landmarks.yellowBridge(11),
  ...plate(WATER),
  box([13, 3, 38], [-28, 0, 0], GRASS, {
    bevel: 1,
  }),
  box([13, 3, 38], [28, 0, 0], GRASS, { bevel: 1 }),
  box([11, 46, 11], [-13, 0, -21], "#30474f", { bevel: 0.3 }),
  ...windows(11, [6, 44], [-13, -21]),
  box([12, 58, 12], [3, 0, -24], "#5c7f8c", { bevel: 0.3 }),
  ...windows(12, [6, 56], [3, -24]),
  post([0.3, 8, 10], [3, 58, -24], "#5c7f8c", { sides: 4, turn: [0, Math.PI / 4, 0] }),
  box([10, 34, 10], [18, 0, -19], "#8f5f55", { bevel: 0.3 }),
  ...windows(10, [6, 32], [18, -19]),
];

const stLouis: readonly Part[] = [
  ...landmarks.stLouis,
  ...plate(GRASS),
  box([50, 0.8, 9], [0, 0, 26], WATER, { finish: "metal" }),
  box([15, 11, 11], [0, 0, -18], STONE, { finish: "stone", bevel: 0.4 }),
  post([5, 5.6, 5], [0, 11, -18], STONE, { sides: 20 }),
  ball(5, [0, 16, -18], "#5aa394"),
  post([0.3, 0.8, 5], [0, 20.4, -18], "#5aa394"),
  ...tree(-14, 12, 1.2),
  ...tree(14, 12, 1.2),
];

const teaneck: readonly Part[] = [
  ...landmarks.teaneck,
  ...plate(GRASS),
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
