import { buildLamp } from "@/components/scene/street-greenery";
import { assemble, ball, bar, box, lump, post, type Part } from "@/components/scene/street-kit";
import { put, together, type Shoot } from "./studio";

// The apartment house of `ReportWindows`, seen straight on, so that the page can light its windows,
// and the seal on a sent report.

/** `ReportWindows` draws in a frame of 360 by 470 with the ground at 430. */
const FRAME = { width: 360, height: 470, ground: 430 } as const;
const SCALE = 4;
const AWAY = 420;
const WINDOWS = {
  columns: 9,
  floors: 8,
  x: 49,
  y: 74,
  stepX: 30,
  stepY: 38,
  w: 20,
  h: 25,
} as const;
const HOUSE = { width: 73, height: 93, depth: 30 } as const;
const [BRICK, STONE, TEAL, DARK] = ["#b9553c", "#e9e1d1", "#3f9c94", "#0d1d26"];

const acrossAt = (x: number) => (x - FRAME.width / 2) / SCALE;
const upAt = (y: number) => (FRAME.ground - y) / SCALE;
const straightOn = (width: number, height: number, y: number): Shoot["view"] => ({
  fieldOfView: (Math.atan(height / 2 / AWAY) * 360) / Math.PI,
  from: [0, y, AWAY],
  at: [0, y, 0],
});

const windows: readonly Part[] = Array.from(
  { length: WINDOWS.columns * WINDOWS.floors },
  (_, index) => {
    const x = acrossAt(WINDOWS.x + (index % WINDOWS.columns) * WINDOWS.stepX + WINDOWS.w / 2);
    const top = upAt(WINDOWS.y + Math.floor(index / WINDOWS.columns) * WINDOWS.stepY);
    const [w, h] = [WINDOWS.w / SCALE, WINDOWS.h / SCALE];
    return [
      // Lit by nothing here: a bright window on the page is a report.
      box([w, h, 0.4], [x, top - h, 0], DARK, { finish: "glow" }),
      box([w + 1.6, 0.9, 1.6], [x, top - h - 0.9, 0.4], STONE, { bevel: 0.2 }),
      box([w + 1.2, 0.9, 1.1], [x, top, 0.3], STONE, { bevel: 0.2 }),
      ...[-1, 1].map((side) =>
        box([0.5, h, 0.8], [x + side * (w / 2 + 0.25), top - h, 0.3], STONE),
      ),
    ];
  },
).flat();

const door: readonly Part[] = [
  box([12, 10, 0.6], [0, 0, 0.2], DARK),
  ...[-2.6, 2.6].map((x) => box([4.6, 9, 0.5], [x, 0, 0.7], "#e2654f", { bevel: 0.3 })),
  ...[-0.9, 0.9].map((x) => ball(0.4, [x, 4.4, 1.2], "#ffd887")),
  box([17, 1.4, 6], [0, 10.2, 2.6], TEAL, { bevel: 0.4 }),
  box([16, 0.5, 5.4], [0, 9.8, 2.6], "#ffd58a", { finish: "glow" }),
  box([15, 0.9, 5], [0, 0, 2.4], STONE, { bevel: 0.3 }),
];

const roof: readonly Part[] = [
  box([HOUSE.width + 5, 2.6, HOUSE.depth], [0, HOUSE.height - 0.6, -HOUSE.depth / 2 + 2.4], STONE, {
    bevel: 0.5,
  }),
  ...Array.from({ length: 19 }, (_, index) =>
    box([1.8, 1.8, 2.4], [-36 + index * 4, HOUSE.height - 2.4, 1.2], STONE, { bevel: 0.2 }),
  ),
  // The water tower and the machines.
  ...[-23, -15].map((x) =>
    bar([x, HOUSE.height, -12], [x * 0.98, HOUSE.height + 5, -12], 0.9, "#4c5c58"),
  ),
  post([5.4, 5.4, 7], [-19, HOUSE.height + 4, -12], "#b0683d", { sides: 24 }),
  post([0.4, 6.2, 3.4], [-19, HOUSE.height + 11, -12], "#57727a", { sides: 24 }),
  box([13, 6, 9], [20, HOUSE.height + 1, -12], "#93a6ab", { bevel: 0.7, finish: "metal" }),
];

const ground: readonly Part[] = [
  box([90, 1.6, 40], [0, -1.6, -6], "#a3b3b3", { bevel: 0.3 }),
  box([90, 9, 40], [0, -10.6, -7], "#223038"),
  ...[-34, -17, 0, 17, 34].map((x) => box([9, 1.1, 1], [x, -6.4, 13], "#dfe8e4")),
  ...[-1, 1].flatMap((side) => [
    box([13, 2.6, 4], [side * 17, 0, 4], "#c9bda8", { bevel: 0.4 }),
    ...[-4.4, 0, 4.4].map((dx, index) => lump(2.7, [side * 17 + dx, 3.4, 4], "#4c9f78", index)),
  ]),
];

export const HOUSES: Readonly<Record<string, Shoot>> = {
  "report-house": {
    width: 900,
    height: 1175,
    night: 0.3,
    view: straightOn(FRAME.width / SCALE, FRAME.height / SCALE, upAt(FRAME.height / 2)),
    build: ({ finishes, spot }) => {
      const lamps = [-1, 1].map((side) => {
        const lamp = buildLamp(finishes, spot);
        lamp.shine(0.8);
        // Its pool of light lies flat, so from here it would be a line.
        lamp.group.children[2]!.visible = false;
        return put(lamp.group, [side * 41, 0, 8], { turn: side > 0 ? Math.PI : 0, size: 0.56 });
      });
      return {
        all: together(
          assemble(
            [
              box([HOUSE.width, HOUSE.height, HOUSE.depth], [0, 0, -HOUSE.depth / 2], BRICK, {
                finish: "brick",
              }),
              box([HOUSE.width + 1.4, 3, HOUSE.depth], [0, 0, -HOUSE.depth / 2 + 0.7], STONE),
              ...windows,
              ...door,
              ...roof,
              ...ground,
            ],
            finishes,
          ),
          ...lamps,
        ),
      };
    },
  },
  /** `Receipt` draws in a frame of 120 by 120. */
  "report-seal": {
    width: 448,
    height: 448,
    night: 0,
    view: { ...straightOn(30, 30, 0), from: [70, 60, AWAY - 20] } as Shoot["view"],
    build: ({ finishes }) => {
      const facing = { turn: [Math.PI / 2, 0, 0], sides: 48 } as const;
      return {
        all: assemble(
          [
            post([13, 13, 2.6], [0, 0, -2.6], "#ffb93b", facing),
            post([10.6, 10.6, 0.5], [0, 0, 0], "#174756", facing),
            ...Array.from({ length: 28 }, (_, index) => {
              const angle = (index / 28) * Math.PI * 2;
              return ball(0.55, [Math.cos(angle) * 11.8, Math.sin(angle) * 11.8, 0.1], "#fff1cf");
            }),
            post([4.27, 0.2, 7.6], [0, -8, 3], "#ff7d68", { sides: 48 }),
            ball(4.9, [0, 2, 3], "#ff7d68"),
            bar([-2, 2, 8], [-0.5, 0.4, 8.1], 1.1, "#ffffff"),
            bar([-0.5, 0.4, 8.1], [2.5, 3.6, 7.8], 1.1, "#ffffff"),
          ],
          finishes,
        ),
      };
    },
  },
};
