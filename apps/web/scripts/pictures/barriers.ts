import { Group, Mesh, MeshStandardMaterial, PlaneGeometry } from "three";
import type { BarrierType } from "@/lib/barriers";
import { buildLamp, buildTree } from "@/components/scene/street-greenery";
import { buildHomes, type Block } from "@/components/scene/street-homes";
import {
  assemble,
  bar,
  box,
  drawnTexture,
  post,
  type Finishes,
  type Part,
} from "@/components/scene/street-kit";
import { barricade, buildSlab, cone, stripedBoard } from "@/components/scene/street-repairs";
import { put, together, type Set, type Shoot } from "./studio";

// The five kinds of barrier, each at the end of the same block, seen by someone about to meet it.

const SIZE = 720;
const PAVING = "#7d9296";
const CURBSTONE = "#c3cfcd";
const GRASS = "#2f6e53";
const SIDEWALK = { left: -24, right: 20 } as const;
const FAR = -460;
const VIEW = { fieldOfView: 46, from: [-1, 37, 66], at: [-1, 8, -42] } as const;

const LEFT: readonly Block[] = [
  { x: -150, y: -128, width: 100, depth: 88, height: 84, style: 2 },
  { x: -146, y: -236, width: 92, depth: 92, height: 118, style: 1 },
  { x: -150, y: -346, width: 100, depth: 92, height: 84, style: 3 },
];
const ACROSS: readonly Block[] = [
  { x: 118, y: -250, width: 92, depth: 60, height: 66, style: 5 },
  { x: 100, y: -380, width: 100, depth: 60, height: 118, style: 4 },
  { x: -40, y: -520, width: 118, depth: 50, height: 134, style: 0 },
];

function buildings(finishes: Finishes, blocks: readonly Block[]) {
  const homes = buildHomes(finishes, blocks);
  homes.light((building, pane) => ((building * 7 + pane * 5) % 11 < 5 ? 0.9 : 0), []);
  return homes.groups;
}
function lamp({ finishes, spot }: Set, x: number, z: number, turn = Math.PI) {
  const made = buildLamp(finishes, spot);
  made.shine(0.75);
  return put(made.group, [x, 0, z], { turn });
}
const tree = ({ finishes }: Set, x: number, z: number, size = 1, look = 3) =>
  put(buildTree(finishes, look, size).group, [x, 0, z], { size });

/** A sidewalk from `near` to `far`, with its curb, the road on the right and grass on the left. */
function walk(near: number, far: number = FAR): readonly Part[] {
  const [wide, middle] = [SIDEWALK.right - SIDEWALK.left, (SIDEWALK.right + SIDEWALK.left) / 2];
  const [length, at] = [near - far, (near + far) / 2];
  return [
    box([wide, 4, length], [middle, -4, at], PAVING, { finish: "paving" }),
    box([3, 4.3, length], [SIDEWALK.right + 1.4, -4, at], CURBSTONE),
  ];
}
const ground = (near = 130): readonly Part[] => [
  box([700, 1, near - FAR + 200], [0, -5.2, (near + FAR) / 2 - 100], "#223038"),
  box([330, 4, near - FAR + 160], [SIDEWALK.left - 165, -4.1, (near + FAR) / 2 - 80], GRASS),
  box([260, 4, near - FAR + 160], [226, -4.1, (near + FAR) / 2 - 80], GRASS),
  ...Array.from({ length: 16 }, (_, index) =>
    box([1.6, 0.3, 15], [58, -4.2, 70 - index * 32], "#dfe8e4"),
  ),
];

function street(set: Set, walkParts: readonly Part[], ...things: readonly Group[]) {
  return together(
    assemble([...ground(), ...walkParts], set.finishes),
    ...buildings(set.finishes, [...LEFT, ...ACROSS]),
    lamp(set, 15, -78),
    lamp(set, 15, -210),
    tree(set, -36, -26, 0.85),
    tree(set, -36, -150, 0.95, 5),
    tree(set, 112, -120, 1.2, 6),
    tree(set, 124, -190, 1.3, 2),
    ...things,
  );
}

/** From the crossing: the curb runs right across the way, with no ramp cut into it. */
function missingRamp(set: Set): Group {
  const curb = 8;
  const edge = -16;
  const depth = edge - FAR;
  const middle = (edge + FAR) / 2;
  const raised = put(
    together(
      assemble(
        [
          box([700, curb, depth], [0, -curb, middle], GRASS),
          box([700, curb + 0.2, 40], [0, -curb, edge - 20], PAVING, { finish: "paving" }),
          box([52, curb + 0.3, depth], [-1, -curb, middle], PAVING, { finish: "paving" }),
          box([700, curb + 0.6, 3.4], [0, -curb, edge], "#e3ebe8", { bevel: 0.6 }),
          box([60, 0.5, 2], [-1, 0.4, edge + 0.8], "#ff8b78", { finish: "glow" }),
        ],
        set.finishes,
      ),
      ...buildings(set.finishes, [
        { x: -150, y: -150, width: 108, depth: 80, height: 84, style: 2 },
        { x: 44, y: -156, width: 108, depth: 80, height: 100, style: 1 },
        { x: -146, y: -270, width: 100, depth: 90, height: 118, style: 3 },
        { x: 50, y: -280, width: 100, depth: 90, height: 134, style: 5 },
        { x: -60, y: -460, width: 120, depth: 50, height: 118, style: 4 },
      ]),
      lamp(set, 32, -30, Math.PI),
      tree(set, -40, -44, 0.8),
      tree(set, 78, -48, 0.9, 5),
    ),
    [0, 0, 0],
  );
  const road = assemble(
    [
      box([700, 1, 240], [0, -curb - 1, 90], "#223038"),
      ...[-2, -1, 0, 1, 2].map((index) =>
        box([8.4, 0.3, 74], [index * 14.6 - 1, -curb, 26], "#e6eeea"),
      ),
    ],
    set.finishes,
  );
  return together(raised, road);
}

/** Cracks running from the lifted slab toward us, as points across and along. */
const CRACKS = [
  [
    [-12, -6],
    [-10.4, -2],
    [-12.6, 1],
    [-10, 5],
    [-11.4, 9],
    [-9.6, 14],
  ],
  [
    [-12.6, 1],
    [-16, 3],
    [-17, 7],
  ],
  [
    [7, -6],
    [8.6, -1],
    [6.4, 3],
    [9, 7],
    [8, 12],
  ],
  [
    [6.4, 3],
    [2.4, 5],
    [1, 9],
  ],
] as const;

function brokenSurface(set: Set): Group {
  const slab = buildSlab(set.finishes);
  slab.mend(0);
  const cracks = assemble(
    [
      ...CRACKS.flatMap((crack) =>
        crack.slice(1).map(([x, z], index) => {
          const [fromX, fromZ] = crack[index]!;
          return bar([fromX, 0, fromZ], [x, 0, z], 0.62 - index * 0.09, "#33474f");
        }),
      ),
      ...[-15, -6, 7, 15].map((x, index) =>
        box([2.6, 1.4, 2], [x, 0, 1 + index * 3], "#9fb0b1", {
          turn: [0, index, 0.3],
          bevel: 0.4,
        }),
      ),
    ],
    set.finishes,
  );
  return street(set, walk(130), put(slab.group, [-2, 0, -26], { size: 1.55, turn: 0.1 }), cracks);
}

function obstruction(set: Set): Group {
  const boards = barricade(set.finishes, stripedBoard());
  boards.lamps.forEach(({ material }) => (material.emissiveIntensity = 2.6));
  const cones = (size: number, x: number, z: number) =>
    put(assemble(cone(0, 0), set.finishes), [x, 0, z], { size });
  return street(
    set,
    walk(130),
    put(boards.group, [-2, 0, -20], { size: 1.5, turn: 0.14 }),
    cones(2.1, -14, 14),
    cones(1.8, 13, 6),
  );
}

function sidewalkEnds(set: Set): Group {
  const end = 4;
  const trail = Array.from({ length: 16 }, (_, index) => {
    const z = end - 11 - index * 13;
    return post(
      [9 - index * 0.2, 9 - index * 0.2, 0.4],
      [Math.sin(index * 0.55) * 7 - 3, 0, z],
      "#8a6a4a",
      {
        sides: 14,
      },
    );
  });
  const tufts = Array.from({ length: 46 }, (_, index) => {
    const x = SIDEWALK.left + 2 + ((index * 37) % 42);
    const z = end - 3 - ((index * 53) % 90);
    return [-0.5, 0, 0.5].map((lean) =>
      bar(
        [x, 0, z],
        [x + lean * 3, 5 + (index % 3), z + lean],
        0.7,
        index % 2 ? "#62b183" : "#4c9f78",
      ),
    );
  }).flat();
  const texture = drawnTexture(256, 256, (pen) => {
    pen.fillStyle = "#f4f7f4";
    pen.fillRect(0, 0, 256, 256);
    pen.strokeStyle = "#1b262b";
    pen.lineWidth = 9;
    pen.strokeRect(14, 14, 228, 228);
    pen.fillStyle = "#1b262b";
    pen.textAlign = "center";
    pen.font = "800 48px 'Helvetica Neue', sans-serif";
    pen.fillText("Sidewalk", 128, 116);
    pen.fillText("ends", 128, 176);
  });
  const sign = together(
    assemble([post([0.8, 0.8, 30], [0, 0, 0], "#90a4a9", { finish: "metal" })], set.finishes),
    put(
      new Mesh(
        new PlaneGeometry(17, 17),
        new MeshStandardMaterial({ map: texture, roughness: 0.5 }),
      ),
      [0, 27, 1],
    ),
  );
  return street(
    set,
    [
      ...walk(130, end),
      box([44, 4, 470], [-2, -4.05, end - 235], GRASS),
      box([3, 4.3, 470], [SIDEWALK.right + 1.4, -4, end - 235], CURBSTONE),
      box([44, 5, 1], [-2, -4.4, end + 0.2], "#c3cfcd"),
      ...trail,
      ...tufts,
    ],
    put(sign, [14, 0, -8], { turn: -0.12 }),
  );
}

/** The sidewalk climbs away far too steeply; the houses beside it stand on steps. */
function steepSlope(set: Set): Group {
  const slope = 0.52;
  const length = 210;
  const foot = 6;
  const rise = (z: number) => Math.max(0, foot - z) * Math.tan(slope);
  const hill = put(
    assemble(
      [
        box([44, 4, length], [-2, -4, -length / 2], PAVING, { finish: "paving" }),
        box([3, 4.4, length], [SIDEWALK.right + 1.4, -4, -length / 2], CURBSTONE),
        box([90, 1, length], [68, -5, -length / 2], "#223038"),
        box([330, 4, length], [-190, -4.2, -length / 2], GRASS),
        box([200, 4, length], [214, -4.2, -length / 2], GRASS),
        ...Array.from({ length: 10 }, (_, index) =>
          box([1.6, 0.3, 15], [64, -3.9, -14 - index * 32], "#dfe8e4"),
        ),
        // Where the climb begins.
        box([46, 0.5, 2.4], [-2, 0, -1.2], "#ff8b78", { finish: "glow" }),
      ],
      set.finishes,
    ),
    [0, 0, foot],
  );
  hill.rotation.x = slope;
  const steps: readonly Block[] = [
    { x: -124, y: -76, width: 84, depth: 66, height: 66, style: 2 },
    { x: -124, y: -154, width: 84, depth: 66, height: 66, style: 3 },
    { x: -124, y: -232, width: 84, depth: 66, height: 66, style: 1 },
    { x: 122, y: -150, width: 84, depth: 66, height: 66, style: 4 },
    { x: 122, y: -240, width: 84, depth: 66, height: 66, style: 5 },
  ];
  const homes = buildings(set.finishes, steps);
  homes.forEach((home, index) => {
    const { x, y, width, depth } = steps[index]!;
    const base = rise(y + depth) + 4;
    home.position.y = base;
    const plinth = assemble(
      [
        box([width + 8, 60, depth + 8], [x + width / 2, base - 60, y + depth / 2], "#8d8478", {
          finish: "stone",
        }),
      ],
      set.finishes,
    );
    hill.parent?.add(plinth);
    home.userData.plinth = plinth;
  });
  const lamps = [-50, -140].map((z) => put(lamp(set, 15, z), [15, rise(z), z], { turn: Math.PI }));
  return together(
    assemble([...walk(130, foot), ...ground()], set.finishes),
    hill,
    ...homes,
    ...homes.map((home) => home.userData.plinth as Group),
    ...lamps,
    put(tree(set, 112, -60, 1), [112, rise(-60), -60]),
  );
}

const SCENES: Record<BarrierType, (set: Set) => Group> = {
  missing_curb_ramp: missingRamp,
  surface_problem: brokenSurface,
  obstruction,
  no_sidewalk: sidewalkEnds,
  steep_slope: steepSlope,
};
const VIEWS: Partial<Record<BarrierType, Shoot["view"]>> = {
  missing_curb_ramp: { fieldOfView: 46, from: [-1, 27, 70], at: [-1, 3, -40] },
  steep_slope: { fieldOfView: 50, from: [104, 30, 92], at: [-22, 47, -74] },
};

export const barrierPicture = (type: BarrierType): Shoot => ({
  width: SIZE,
  height: SIZE,
  view: VIEWS[type] ?? VIEW,
  night: 0.35,
  build: (set) => ({ all: SCENES[type](set) }),
});
