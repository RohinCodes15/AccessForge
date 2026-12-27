import { TorusGeometry } from "three";
import {
  assemble,
  ball,
  bar,
  box,
  lump,
  post,
  slice,
  type At,
  type Part,
} from "@/components/scene/street-kit";
import type { Shoot } from "./studio";

// The site's symbols: one thing for each kind of barrier, place and source. They are read at the
// size of a fingertip, so each is a few big shapes in strong colours, and nothing else.

const SIZE = 192;
const VIEW = { angle: 0.5, elevation: 0.38, margin: 0.01 } as const;
/** The camera fits the box around a thing. Some do not fill theirs, so it steps closer. */
const OWN_VIEW: Readonly<Record<string, Partial<Record<keyof typeof VIEW, number>>>> = {
  "place-education": { margin: -0.13 },
  "source-osm": { margin: -0.07 },
  "barrier-no_sidewalk": { margin: -0.03 },
  // The crack shows only from above.
  "barrier-surface_problem": { elevation: 0.82, margin: -0.02 },
};

const [CONCRETE, CONCRETE_DARK, SOIL, GRASS] = ["#cbd5d2", "#8fa09f", "#7a5236", "#3f9b6c"];
const [CORAL, ORANGE, WHITE, INK] = ["#ff5f4a", "#ff7a2a", "#fdfbf4", "#22363e"];
const [YELLOW, JEANS, SKIN, STEEL] = ["#ffbe2e", "#3f6fa8", "#b8795a", "#dfe8e6"];
const [ROSE, BLUE, PURPLE, GREEN] = ["#e0567c", "#3f83d6", "#8a63d2", "#7aa832"];
const [TEAL, MAGENTA, CLAY, FOREST] = ["#25a3ad", "#c9489f", "#ee8a4c", "#2f9e6b"];

const flat = -Math.PI / 2;

/** A ring that stands up and faces the front. */
const ring = (radius: number, thick: number, at: At, color: string): Part => ({
  geometry: new TorusGeometry(radius, thick, 14, 40).translate(...at),
  color,
  finish: "matte",
});

/** Someone in a wheelchair, from the side, on their way to the right. */
const rider: readonly Part[] = [
  ring(6, 1.15, [0, 7.1, -4], "#5c6f74"),
  ring(6, 1.25, [0, 7.1, 4], STEEL),
  post([1.6, 1.6, 1.6], [0, 7.1, 3.4], STEEL, { turn: [Math.PI / 2, 0, 0] }),
  bar([-2.6, 9, 0], [-1, 17.5, 0], 6.4, YELLOW),
  ball(3.2, [-1, 17.5, 0], YELLOW),
  ball(3.7, [0.2, 24, 0], SKIN),
  bar([-2, 9, 0], [7, 9.4, 0], 5, JEANS),
  ball(2.5, [7, 9.4, 0], JEANS),
  bar([7, 9.4, 0], [9.6, 2.6, 0], 4.2, JEANS),
  box([6, 2.2, 5], [10.8, 0.6, 0], INK, { bevel: 0.8 }),
  bar([0, 16.6, 3.4], [5.4, 12.4, 4.4], 2.6, YELLOW),
];

/** How the hill leans, rising to the left. */
const HILL = -Math.atan(25 / 34);
/** The same person on their way up it. */
const climbing: readonly Part[] = rider.map(({ geometry, ...look }) => ({
  ...look,
  geometry: geometry
    .clone()
    .rotateY(Math.PI)
    .scale(0.86, 0.86, 0.86)
    .rotateZ(HILL)
    .translate(3.4, 9.6, 0),
}));

/** An X that stands up, `size` from tip to tip. */
const cross = (size: number, thick: number, [x, y, z]: At, color: string): readonly Part[] =>
  [-1, 1].map((side) => {
    const reach = (size - thick) / 2.83;
    return bar([x - reach * side, y - reach, z], [x + reach * side, y + reach, z], thick, color);
  });

const JAGGED = [
  [3.4, 13],
  [-2.6, 6.4],
  [3.2, 1.6],
  [-3, -4.4],
  [2.2, -13],
] as const;

/** Half a slab from above, broken along the middle. */
const half = (side: number): readonly (readonly [number, number])[] => [
  [side * 13.4, 13],
  ...JAGGED,
  [side * 13.4, -13],
];

const SYMBOLS: Readonly<Record<string, readonly Part[]>> = {
  // Stopped by a step.
  "barrier-missing_curb_ramp": [
    ...rider,
    box([11, 10, 24], [21.4, 0, 0], CONCRETE, { bevel: 0.6 }),
    box([2.4, 10.4, 24.4], [15, 0, 0], CORAL, { bevel: 0.6 }),
  ],
  // A slab broken in two, one half heaved up.
  "barrier-surface_problem": [
    box([29, 3, 27], [0, -3, 0], "#c93a2b", { bevel: 0.6 }),
    slice(half(-1), 5, [-1.5, 4.4, 0], CONCRETE, { turn: [flat, 0, 0.24] }),
    slice(half(1), 5, [1.7, 0.4, 0], CONCRETE_DARK, { turn: [flat, 0, -0.05] }),
    box([5, 3.4, 4], [2.4, 3.6, 14], CONCRETE, { turn: [0.3, 0.6, 0.2], bevel: 0.7 }),
  ],
  "barrier-obstruction": [
    box([19, 2.6, 19], [0, 0, 0], "#d9531f", { bevel: 1 }),
    post([1.7, 7.4, 26], [0, 2.4, 0], ORANGE, { sides: 40 }),
    post([5.1, 6.4, 5.6], [0, 7.6, 0], WHITE, { sides: 40 }),
    post([3.3, 4.4, 4.6], [0, 17.6, 0], WHITE, { sides: 40 }),
  ],
  // Paving that stops, and no way on.
  "barrier-no_sidewalk": [
    box([32, 3, 20], [0, -3, 0], GRASS, { bevel: 0.8 }),
    box([7.4, 4.4, 18], [-11.8, 0, 0], CONCRETE, { bevel: 0.7 }),
    box([7.4, 4.4, 18], [-3.8, 0, 0], CONCRETE, { bevel: 0.7 }),
    ...cross(26, 5.6, [8.4, 11.6, 2], CORAL),
  ],
  // On a hill that is too steep.
  "barrier-steep_slope": [
    slice(
      [
        [-19, 0],
        [15, 0],
        [-19, 25],
      ],
      19,
      [0, 0, -9.5],
      CONCRETE,
    ),
    box([40.4, 1.6, 19.6], [-1.6, 12.6, 0], CORAL, { turn: [0, 0, HILL] }),
    ...climbing,
  ],

  "place-health": [
    box([9, 27, 9], [0, 0, 0], ROSE, { bevel: 1.2 }),
    box([27, 9, 9], [0, 9, 0], ROSE, { bevel: 1.2 }),
  ],
  "place-education": [
    post([8, 8.6, 10], [0, 0, 0], "#2c5f9f", { sides: 32 }),
    box([24, 3, 24], [0, 9, 0], BLUE, { turn: [0, Math.PI / 4, 0], bevel: 0.8 }),
    ball(1.9, [0, 12.4, 0], YELLOW),
    bar([0, 12.6, 0], [10.6, 12.6, 8.8], 1.6, YELLOW),
    bar([10.6, 12.6, 8.8], [10.6, 4, 8.8], 1.6, YELLOW),
    post([1.2, 2.7, 6.4], [10.6, -1.6, 8.8], YELLOW),
  ],
  "place-community": [
    ...(
      [
        [0, 27, 0.06, PURPLE],
        [7, 24, -0.16, "#c9489f"],
        [14, 26, 0.1, "#5b4796"],
      ] as const
    ).flatMap(([y, wide, turn, color]) => [
      box([wide - 1.4, 4.4, 16.6], [0.6, y + 1, 0], WHITE, { turn: [0, turn, 0] }),
      box([wide, 1.3, 18.6], [0, y, 0], color, { turn: [0, turn, 0] }),
      box([wide, 1.3, 18.6], [0, y + 5.4, 0], color, { turn: [0, turn, 0] }),
      box([1.4, 6.6, 18.6], [-wide / 2, y, 0], color, { turn: [0, turn, 0] }),
    ]),
  ],
  "place-food": [
    box([20, 20, 13], [0, 0, 0], GREEN, { bevel: 0.8 }),
    box([20.4, 3, 13.4], [0, 17.6, 0], "#5e8622", { bevel: 0.5 }),
    ball(5.4, [-3.4, 22.6, 1], "#e2483d"),
    bar([-3.4, 27, 1], [-2.6, 30.4, 1], 1, SOIL),
    bar([5, 16, 0], [9.4, 33, -1], 5, "#e0a05a"),
    ball(2.5, [9.4, 33, -1], "#e0a05a"),
  ],
  "place-transit": [
    box([15, 19, 33], [0, 3, 0], TEAL, { bevel: 2 }),
    box([12.4, 8, 1], [0, 11, 16.4], INK, { bevel: 0.4 }),
    box([1, 7.4, 26], [7.4, 11.4, -1], INK, { bevel: 0.4 }),
    box([15.4, 2, 33.2], [0, 7.6, 0], WHITE, { bevel: 0.6 }),
    ...[-4.8, 4.8].map((x) => ball(1.5, [x, 5.4, 16.2], "#ffe08a", { finish: "glow" })),
    ...[-10, 10].flatMap((z) =>
      [-6.4, 6.6].map((x) =>
        post([3.7, 3.7, 2.4], [x + 1.2, 3.7, z], INK, { turn: [0, 0, Math.PI / 2], sides: 24 }),
      ),
    ),
  ],
  "place-park": [
    post([1.9, 2.6, 13], [0, 0, 0], "#8a5a3a"),
    lump(9.6, [0, 19, 0], "#3fa872", 4),
    lump(6.6, [-7, 14.6, 2], "#358f61", 2),
    lump(6.6, [7, 15.4, 1], "#4fba83", 7),
  ],

  "source-community": (
    [
      [-9, -5, 0.8, "#c96a34"],
      [9, -5, 0.8, "#c96a34"],
      [0, 3, 1.12, CLAY],
    ] as const
  ).flatMap(([x, z, size, color]) => [
    post([4.2 * size, 7.4 * size, 13 * size], [x, 0, z], color, { sides: 32 }),
    ball(4.2 * size, [x, 13 * size, z], color),
    ball(5 * size, [x, 20.4 * size, z], size > 1 ? "#ffd3ae" : "#d99a72"),
  ]),
  "source-city": [
    box([32, 3, 19], [0, 0, 0], CONCRETE, { bevel: 0.5 }),
    box([25, 13, 12], [0, 3, -1.4], "#2c5f9f"),
    ...[-11, -3.7, 3.7, 11].map((x) => post([1.9, 1.9, 13], [x, 3, 6], WHITE, { sides: 20 })),
    slice(
      [
        [-16.5, 16],
        [16.5, 16],
        [0, 26.5],
      ],
      18,
      [0, 0, -9],
      BLUE,
    ),
  ],
  "source-field": [
    box([22, 29, 2.6], [0, 0, 0], FOREST, { bevel: 1 }),
    box([18, 23, 1], [0, 1.8, 1.4], WHITE),
    box([10, 4.4, 3.4], [0, 26.4, 0.8], INK, { bevel: 1 }),
    bar([-5.4, 13, 2.8], [-1.2, 8.2, 2.8], 3.2, FOREST),
    bar([-1.2, 8.2, 2.8], [6, 18.6, 2.8], 3.2, FOREST),
    ball(1.6, [-1.2, 8.2, 2.8], FOREST),
  ],
  "source-osm": [
    ...[-1, 0, 1].map((index) =>
      box([11, 2.4, 22], [index * 10.2, index ? 2.4 : 2.8, 0], index ? TEAL : "#a5e3df", {
        turn: [0, 0, index ? 0.44 : -0.44],
      }),
    ),
    post([7, 0.5, 16], [1.4, 3, 1], CORAL, { sides: 32 }),
    ball(7.1, [1.4, 20.8, 1], CORAL),
    ball(3.4, [3.4, 22.4, 6.2], WHITE),
  ],
  "source-sidewalk": [
    box([30, 19, 10], [0, 0, 0], MAGENTA, { bevel: 1.8 }),
    box([11, 5, 8], [0, 17.6, 0], "#8f2f70", { bevel: 1 }),
    post([7.6, 7.6, 5], [0, 9.2, 4.4], WHITE, { turn: [Math.PI / 2, 0, 0], sides: 36 }),
    post([5.6, 5.6, 5.8], [0, 9.2, 4.4], INK, { turn: [Math.PI / 2, 0, 0], sides: 36 }),
    ball(1.6, [2, 11.4, 9.8], WHITE),
    box([4, 2.6, 1], [11, 14, 4.8], "#ffe08a", { finish: "glow" }),
  ],
};

export const SYMBOL_PICTURES: Readonly<Record<string, Shoot>> = Object.fromEntries(
  Object.entries(SYMBOLS).map(([name, parts]) => [
    `symbol-${name}`,
    {
      width: SIZE,
      height: SIZE,
      night: 0,
      view: { ...VIEW, ...OWN_VIEW[name] },
      build: ({ finishes }) => ({ all: assemble(parts, finishes) }),
    } satisfies Shoot,
  ]),
);
