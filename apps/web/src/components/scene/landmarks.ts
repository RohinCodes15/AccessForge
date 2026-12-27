import { bar, box, post, slice, type Part } from "./street-kit";

// One landmark of each city, small enough to know by its outline: on its card on the home page
// (scripts/pictures/cities.ts), and at its real place on the maps (map-city-landmarks.ts). Freely
// simplified: the outline and the colours, not the measures.

export const [STONE, WHITE, STEEL, GLASS] = ["#d9d6c8", "#eef3ee", "#c9d6d8", "#2b4a5a"];
export const [GRASS, SAND, WATER, BRICK] = ["#2f7a5a", "#c9bda8", "#2f8ba3", "#a5533f"];
export const [LAMP, TEAL, YELLOW, RED] = ["#ffd58a", "#3f9c94", "#ffc23b", "#e2654f"];

const around = (count: number, radius: number, from = 0) =>
  Array.from({ length: count }, (_, index) => {
    const angle = from + (index / count) * Math.PI * 2;
    return [Math.cos(angle) * radius, Math.sin(angle) * radius, angle] as const;
  });
export const steps = (count: number) => Array.from({ length: count }, (_, index) => index);

/** Lit windows in rows on the two sides of a tower that face the camera. */
export const windows = (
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
export const dc: readonly Part[] = [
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
];

/** The Space Needle. */
export const seattle: readonly Part[] = [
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
];

const [CREAM, SHINGLE] = ["#f1e8d2", "#5c4a44"];

/** A wall with round arches open to its foot: where each one stands, and half its width. */
const arcade = (
  wide: number,
  [high, spring]: readonly [number, number],
  arches: readonly number[],
  radius: number,
) => [
  [-wide / 2, 0] as const,
  [-wide / 2, high] as const,
  [wide / 2, high] as const,
  [wide / 2, 0] as const,
  ...[...arches].reverse().flatMap((middle) => [
    [middle + radius, 0] as const,
    ...steps(13).map((index) => {
      const angle = (index / 12) * Math.PI;
      return [middle + Math.cos(angle) * radius, spring + Math.sin(angle) * radius] as const;
    }),
    [middle - radius, 0] as const,
  ]),
];

/** A shingled roof with its gable to the front, edged with a broad white board and a finial. */
const gable = (
  [x, front]: readonly [number, number],
  half: number,
  [eave, peak]: readonly [number, number],
  depth: number,
): readonly Part[] => [
  slice(
    [
      [-half, eave],
      [half, eave],
      [0, peak],
    ],
    depth,
    [x, 0, front - depth],
    SHINGLE,
  ),
  slice(
    [
      [2 - half, eave],
      [half - 2, eave],
      [0, peak - 2.4],
    ],
    0.6,
    [x, 0, front],
    CREAM,
    { finish: "siding" },
  ),
  slice(
    [
      [-half - 1, eave - 0.8],
      [0, peak + 1],
      [half + 1, eave - 0.8],
      [half - 3, eave - 0.8],
      [0, peak - 3.6],
      [3 - half, eave - 0.8],
    ],
    1.8,
    [x, 0, front],
    WHITE,
  ),
  post([0.2, 0.7, 5], [x, peak, front + 0.8], WHITE),
];

/** A sash window in a white frame, on a wall that faces the front or the right. */
const sash = (
  [wide, high]: readonly [number, number],
  [x, y, z]: readonly [number, number, number],
  { isLit = false, isOnSide = false } = {},
): readonly Part[] => {
  const pane = (w: number, h: number, thick: number, up: number, color: string) =>
    box(isOnSide ? [thick, h, w] : [w, h, thick], [x, y + up, z], color, {
      finish: color === LAMP ? "glow" : "matte",
    });
  return [
    pane(wide + 1.6, high + 1.6, 0.8, -0.8, WHITE),
    pane(wide, high, 1.4, 0, isLit ? LAMP : GLASS),
    pane(wide, 0.5, 1.8, high / 2, WHITE),
  ];
};

/**
 * The Patterson House at Ardenwood: a cream Queen Anne farmhouse, known by its round tower, its two
 * gables one before the other, and the great arch of its porch.
 */
export const fremont: readonly Part[] = [
  // The house: a wing to the left, and the gabled front.
  box([24, 34, 26], [-14, 0, -7], CREAM, { finish: "siding" }),
  box([35, 34, 34], [10, 0, -5], CREAM, { finish: "siding" }),
  slice(
    [
      [-15, 33],
      [15, 33],
      [0, 47],
    ],
    34,
    [-27, 0, -7],
    SHINGLE,
    { turn: [0, Math.PI / 2, 0] },
  ),
  ...gable([10, 12], 20, [33, 59], 37),
  box([36, 1.4, 35], [10, 16.4, -5], WHITE),
  ...sash([5, 5], [16.5, 38, 12.4]),
  ...sash([3.6, 10], [17, 20, 12.2], { isLit: true }),
  ...sash([3.6, 10], [23, 20, 12.2]),
  ...sash([8, 11], [20, 3, 12.2], { isLit: true }),
  ...[-14, -4, 6].flatMap((z, index) =>
    sash([4, 10], [27.6, 20, z], { isLit: index === 1, isOnSide: true }),
  ),
  // The porch: one great arch, a balcony with two, and a gable of its own.
  box([14, 14, 1], [0, 0, 12.4], "#5a3d2e"),
  box([5, 10, 1], [0, 0, 13], LAMP, { finish: "glow" }),
  slice(arcade(23, [17, 5.6], [0], 8), 2, [0, 0, 18], WHITE),
  ...[-10.5, 10.5].map((x) => box([2, 17, 7], [x, 0, 15.4], CREAM, { finish: "siding" })),
  box([24.4, 1.8, 9.4], [0, 16.4, 16.2], WHITE, { bevel: 0.4 }),
  box([19, 13, 1], [0, 18, 12.4], "#5b6a68"),
  slice(arcade(23, [16, 8], [-5.2, 5.2], 4.3), 1.6, [0, 18, 18.2], WHITE),
  ...steps(11).map((index) => box([0.6, 3.4, 0.6], [index * 1.9 - 9.5, 18, 19], WHITE)),
  box([21, 0.8, 1], [0, 21.4, 19], WHITE),
  ...gable([0, 19.4], 13.4, [33.6, 49], 14),
  ...sash([2.6, 5], [-2.1, 36, 20.2], { isLit: true }),
  ...sash([2.6, 5], [2.1, 36, 20.2], { isLit: true }),
  // The tower.
  post([8, 8, 36], [-25, 0, 5], CREAM, { sides: 32, finish: "siding" }),
  post([8.5, 8.5, 1.6], [-25, 16.4, 5], WHITE, { sides: 32 }),
  post([9, 8.4, 3], [-25, 33.4, 5], WHITE, { sides: 32 }),
  ...[0.05, 0.75, 1.45].flatMap((angle, index) =>
    [4, 20].map((y) =>
      box(
        [3.4, 9.4, 1],
        [Math.sin(angle) * 7.8 - 25, y, Math.cos(angle) * 7.8 + 5],
        (index + y) % 3 ? GLASS : LAMP,
        { turn: [0, angle, 0], finish: (index + y) % 3 ? "matte" : "glow" },
      ),
    ),
  ),
  post([6.6, 10.6, 4], [-25, 36.4, 5], SHINGLE, { sides: 32 }),
  post([0.5, 6.6, 18], [-25, 40.4, 5], SHINGLE, { sides: 32 }),
  post([0.2, 1, 6], [-25, 57.6, 5], WHITE),
  // The side porch and the chimney.
  box([9, 1.4, 20], [32, 0, -3], WHITE),
  ...[-12, -5, 2, 6].map((z) => post([0.8, 0.8, 11], [35.4, 1.4, z], WHITE)),
  slice(
    [
      [0, 12.4],
      [10.6, 12.4],
      [0, 18],
    ],
    22,
    [27, 0, -14],
    SHINGLE,
  ),
  box([4.4, 24, 4.4], [23, 38, -9], BRICK, { finish: "brick" }),
  box([5.4, 1.6, 5.4], [23, 60, -9], BRICK),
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
export const chicago: readonly Part[] = [
  ...willis.flatMap(([x, z, high]) => [
    box([8, high, 8], [x * 8.2, 0, z * 8.2 - 6], "#30474f", { bevel: 0.3 }),
    box([8.3, 2, 8.3], [x * 8.2, high - 6, z * 8.2 - 6], "#16262d"),
    ...windows(8, [4, high - 8], [x * 8.2, z * 8.2 - 6], 5.4),
  ]),
  ...[-3, 3].map((x) => post([0.4, 0.8, 18], [x, 80, -6], WHITE)),
];

/** The LeVeque Tower: a square shaft that steps back to a many-sided crown. */
export const columbus: readonly Part[] = [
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
];

/** One of the yellow bridges over the Allegheny, its road at the given height. */
export const yellowBridge = (deck: number): readonly Part[] => [
  box([72, 2, 9], [0, deck, 8], "#3b4a50"),
  ...[-1, 1].flatMap((side) => {
    const z = 8 + side * 5.4;
    const cable = (at: number) => deck + 4 + (at / 4) ** 2 * 19;
    return [
      box([72, 2.6, 1.3], [0, deck, z], YELLOW),
      ...[-18, 18].map((x) => box([3, deck + 26, 2.4], [x, 0, z], YELLOW, { bevel: 0.5 })),
      ...steps(8).map((index) => {
        const [from, to] = [index - 4, index - 3];
        return bar([from * 4.5, cable(from), z], [to * 4.5, cable(to), z], 1.3, YELLOW);
      }),
      ...steps(7).map((index) =>
        bar(
          [(index - 3) * 4.5, deck + 2, z],
          [(index - 3) * 4.5, cable(index - 3), z],
          0.6,
          YELLOW,
        ),
      ),
      ...[-1, 1].flatMap((end) => [
        bar([end * 18, deck + 23, z], [end * 35, deck + 3, z], 1.3, YELLOW),
        ...[22.4, 26.8, 31].map((x) =>
          bar([end * x, deck + 2, z], [end * x, deck + 23 - ((x - 18) / 17) * 20, z], 0.6, YELLOW),
        ),
      ]),
    ];
  }),
  ...[-18, 18].map((x) => box([3, 2.4, 12], [x, deck + 21, 8], YELLOW, { bevel: 0.5 })),
];

/** The Gateway Arch, by the river. */
export const stLouis: readonly Part[] = [
  ...steps(28).map((index) => {
    // Close to the catenary it is built on.
    const point = (at: number) => {
      const x = (at / 14 - 1) * 30;
      return [x, 74 - 74 * ((Math.cosh(x / 11.6) - 1) / (Math.cosh(30 / 11.6) - 1)), 0] as const;
    };
    const share = Math.abs(index + 0.5 - 14) / 14;
    return bar(point(index), point(index + 1), 2.6 + share * 3, "#dfe9ec", { finish: "metal" });
  }),
];

/** The Teaneck Armory: a long brick drill hall with a tower at each end of its front. */
export const teaneck: readonly Part[] = [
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
];
