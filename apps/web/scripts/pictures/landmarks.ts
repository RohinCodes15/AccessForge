import { buildClinic } from "@/components/scene/side-models";
import { buildFountain, buildTree } from "@/components/scene/street-greenery";
import { assemble, ball, box, post, slice, type Part } from "@/components/scene/street-kit";
import { buildLibrary } from "@/components/scene/street-library";
import { put, together, type Set, type Shoot } from "./studio";

// The five kinds of places a trip can lead to, for the buttons that choose one, and the report
// that moves along the verification stages.

const VIEW = { angle: 0.62, elevation: 0.42, margin: 0.02 } as const;
const [DARK, GLASS] = ["#1b262b", "#17303c"];

function clinic({ finishes }: Set) {
  const made = buildClinic(finishes, "Clinic");
  made.play(0.9, 0.2, 0);
  return made.group;
}

function library({ finishes }: Set) {
  const made = buildLibrary(finishes);
  made.openDoors(0.6);
  return made.group;
}

/** A low-floor bus with its ramp out, nose toward +x. */
function bus({ finishes }: Set) {
  const [body, stripe, steel] = ["#4fae9b", "#f4f6f2", "#c9d6d8"];
  const wheels = [-19, 18].flatMap((x) =>
    [-8.4, 8.4].flatMap((z) => [
      post([4, 4, 3], [x, 4, z - 1.5], DARK, { turn: [Math.PI / 2, 0, 0], sides: 24 }),
      post([1.8, 1.8, 3.4], [x, 4, z - 1.7], steel, { turn: [Math.PI / 2, 0, 0], sides: 16 }),
    ]),
  );
  const panes = [-24, -14.5, -5, 13.5].map((x) =>
    box([8, 8.4, 0.6], [x, 13, 9.1], "#ffd993", { finish: "glow" }),
  );
  return assemble(
    [
      box([62, 23, 18], [0, 3, 0], body, { bevel: 2 }),
      box([62.6, 3, 18.6], [0, 6, 0], stripe, { bevel: 0.6 }),
      box([56, 2.4, 14], [-1, 26, 0], stripe, { bevel: 1 }),
      ...panes,
      // The open door, and the ramp down to the curb.
      box([8.4, 19, 0.8], [4.4, 4.4, 9], GLASS),
      box([8, 0.7, 13], [4.4, 1.6, 15], "#ffb93b", { turn: [0.24, 0, 0] }),
      box([0.8, 11, 15], [31, 12, 0], GLASS, { bevel: 0.3 }),
      box([0.6, 3, 11], [31.2, 23.2, 0], "#ffb93b", { finish: "glow" }),
      ...[-6.4, 6.4].map((z) => box([0.8, 2, 3], [31.2, 7, z], "#fff1cf", { finish: "glow" })),
      ...wheels,
    ],
    finishes,
  );
}

function park({ finishes }: Set) {
  const fountain = buildFountain(finishes);
  fountain.flow(1.4, 1);
  const lawn = assemble(
    [
      post([50, 50, 2], [0, -2, 0], "#2f6e53", { sides: 40 }),
      post([33, 33, 0.4], [0, 0, 0], "#c9bda8", { sides: 40 }),
    ],
    finishes,
  );
  const trees = [
    [-34, -22, 1, 1.1],
    [33, -26, 4, 1.2],
    [-2, -40, 6, 1],
  ].map(([x, z, index, size]) => put(buildTree(finishes, index!, size!).group, [x!, 0, z!]));
  return together(lawn, put(fountain.group, [0, 0, 0], { size: 0.86 }), ...trees);
}

/** A community hall: a wide gable, open doors, and flags on a line. */
function hall({ finishes }: Set) {
  const [half, wall, ridge, deep] = [30, 24, 44, 46];
  const slope = Math.atan2(ridge - wall, half);
  const roof = [-1, 1].map((side) =>
    box(
      [Math.hypot(half, ridge - wall) + 5, 2.4, deep + 7],
      [side * (half / 2 + 1), (wall + ridge) / 2 - 0.6, 0],
      side > 0 ? "#6b5aa6" : "#5d4d94",
      { turn: [0, 0, -side * slope], bevel: 0.5 },
    ),
  );
  const front = deep / 2;
  const flags = Array.from({ length: 9 }, (_, index): Part => {
    const x = -32 + index * 8;
    const y = 20 - Math.sin(((index + 0.5) / 9) * Math.PI) * 4;
    return slice(
      [
        [-2.6, 0],
        [2.6, 0],
        [0, -5],
      ],
      0.6,
      [x, y, front + 14],
      ["#ffb93b", "#ff8b78", "#5ce6a1", "#f4ead6"][index % 4]!,
    );
  });
  const window = (x: number) => [
    box([10, 12, 0.8], [x, 7, front + 0.2], "#f4ead6", { bevel: 0.2 }),
    box([8, 10, 0.8], [x, 8, front + 0.5], "#ffc867", { finish: "glow" }),
    box([0.6, 10, 1], [x, 8, front + 0.7], "#f4ead6"),
  ];
  return assemble(
    [
      slice(
        [
          [-half, 0],
          [half, 0],
          [half, wall],
          [0, ridge],
          [-half, wall],
        ],
        deep,
        [0, 0, -deep / 2],
        "#f3e7cf",
        { finish: "siding" },
      ),
      ...roof,
      box([half * 2 + 3, 3, deep + 3], [0, 0, 0], "#8d8478", { finish: "stone" }),
      box([17, 21, 1], [0, 0.4, front + 1.2], "#f4ead6", { bevel: 0.3 }),
      box([14, 19, 1], [0, 0.4, front + 1.6], "#ffd993", { finish: "glow" }),
      ...[-1, 1].map((side) =>
        box([7, 18.6, 0.8], [side * 10.4, 0.6, front + 4.6], "#6b5aa6", {
          turn: [0, -side * 1.1, 0],
          bevel: 0.2,
        }),
      ),
      box([20, 0.6, 16], [0, 0, front + 9], "#c9bda8", { finish: "paving" }),
      ...window(-19),
      ...window(19),
      post([4.4, 4.4, 1], [0, 32, front + 0.2], "#f4ead6", { turn: [Math.PI / 2, 0, 0] }),
      post([3.4, 3.4, 1], [0, 32, front + 0.6], "#ffc867", {
        turn: [Math.PI / 2, 0, 0],
        finish: "glow",
      }),
      ...[-36, 36].flatMap((x) => [
        post([0.8, 1, 23], [x, 0, front + 14], "#2c444c"),
        ball(1.4, [x, 23.6, front + 14], "#ffb93b"),
      ]),
      ...flags,
    ],
    finishes,
  );
}

/** A report on its clipboard, standing on a round foot like a piece in a board game. */
function report({ finishes }: Set) {
  const front = 1.7;
  const line = (y: number, wide: number) =>
    box([wide, 1.3, 0.5], [(wide - 17) / 2 + 2.5, y, front + 0.4], "#7199a6");
  return assemble(
    [
      post([13, 14.5, 4], [0, 0, 0], "#ffb93b", { sides: 40 }),
      post([10.5, 10.5, 1], [0, 4, 0], "#ffd27d", { sides: 40 }),
      box([26, 34, 2.6], [0, 4.6, 0], "#8a5e3f", { bevel: 1.1 }),
      box([21.6, 27, 0.8], [0, 6.8, front - 0.4], "#fff6ea", { bevel: 0.2 }),
      box([11, 4.4, 2.4], [0, 34.4, front - 0.6], "#c9d6d8", { bevel: 0.8, finish: "metal" }),
      ball(1.5, [0, 38.6, front - 0.4], "#c9d6d8", { finish: "metal" }),
      line(28.4, 13),
      line(24.6, 17),
      // A pin for the place it is about. No tick: most reports are not verified.
      post([3.4, 0.3, 7], [0, 9.6, front + 0.8], "#e2654f"),
      ball(3.5, [0, 17.4, front + 0.8], "#e2654f"),
      ball(1.4, [0, 17.6, front + 3.6], "#fff6ea"),
    ],
    finishes,
  );
}

const shootAt = (
  build: (set: Set) => ReturnType<typeof together>,
  view: Shoot["view"] = VIEW,
  [width, height]: readonly [number, number] = [320, 240],
): Shoot => ({ width, height, view, night: 0.25, build: (set) => ({ all: build(set) }) });

export const LANDMARKS: Readonly<Record<string, Shoot>> = {
  "place-essential_services": shootAt(clinic),
  "place-public_transit": shootAt(bus),
  "place-education": shootAt(library),
  "place-recreation": shootAt(park, { angle: 0.5, elevation: 0.5, margin: 0.02 }),
  "place-community_access": shootAt(hall),
  "report-token": shootAt(report, { angle: 0.42, elevation: 0.3, margin: 0.03 }, [192, 240]),
};
