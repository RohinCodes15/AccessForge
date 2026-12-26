import { AdditiveBlending, Group, Mesh, MeshStandardMaterial, PlaneGeometry } from "three";
import { buildLamp, buildTree } from "@/components/scene/street-greenery";
import { buildHomes, type Block } from "@/components/scene/street-homes";
import {
  assemble,
  bar,
  box,
  drawnTexture,
  post,
  slice,
  type Part,
} from "@/components/scene/street-kit";
import { barricade, stripedBoard } from "@/components/scene/street-repairs";
import { put, together, type Set, type Shoot } from "./studio";

// Small night streets for empty, error and missing pages, each a piece of street on its own.

const [PAVING, CURBSTONE, ASPHALT] = ["#7d9296", "#c3cfcd", "#2a3a43"];
const BLOCKS: readonly Block[] = [
  { x: -88, y: -58, width: 46, depth: 32, height: 34, style: 2 },
  { x: -38, y: -58, width: 38, depth: 32, height: 50, style: 5 },
  { x: 4, y: -58, width: 44, depth: 32, height: 34, style: 3 },
  { x: 52, y: -58, width: 36, depth: 32, height: 50, style: 4 },
];
const LAMP_XS = [-62, 0, 62] as const;

const street = (right: number): readonly Part[] => {
  const [wide, middle] = [right + 94, (right - 94) / 2];
  return [
    box([wide, 5, 76], [middle, -5, -26], PAVING, { finish: "paving", bevel: 1.4 }),
    box([wide, 5.2, 3], [middle, -5, 12], CURBSTONE, { bevel: 0.6 }),
    box([wide, 4, 34], [middle, -7, 29], ASPHALT, { bevel: 1.2 }),
    ...Array.from({ length: Math.floor(wide / 26) }, (_, index) =>
      box([13, 0.3, 1.8], [-82 + index * 26, -3, 30], "#dfe8e4"),
    ),
  ];
};

function lamp({ finishes, spot }: Set, x: number, light: number): Group {
  const made = buildLamp(finishes, spot);
  made.shine(light);
  made.group.children.forEach((part) => {
    // Its pool of light must end on the street, not in the air beside it.
    if (
      part instanceof Mesh &&
      (part.material as { blending?: number }).blending === AdditiveBlending
    )
      part.scale.setScalar(0.42);
  });
  return put(made.group, [x, 0, -10], { turn: -0.5, size: 0.92 });
}

function homes({ finishes }: Set, blocks: readonly Block[]) {
  const made = buildHomes(finishes, blocks);
  made.light((building, pane) => ((building * 7 + pane * 5) % 11 < 4 ? 0.85 : 0), []);
  return made.groups;
}

/** Nothing here yet: a place for the first pin, drawn as a dashed line of light. */
function emptySpot({ finishes }: Set): Group {
  const [radius, middle] = [8.6, 21];
  const outline = Array.from({ length: 49 }, (_, index) => {
    const share = index / 48;
    // Down one side to the point, round the top, and back.
    const angle = -Math.PI * 0.18 + share * Math.PI * 1.36;
    return share === 0 || share === 1
      ? ([0, 2] as const)
      : ([Math.cos(angle) * radius, middle + Math.sin(angle) * radius] as const);
  });
  const dense = outline.flatMap(([x, y], index) => {
    const next = outline[index + 1];
    if (!next) return [];
    const steps = Math.max(1, Math.round(Math.hypot(next[0] - x, next[1] - y) / 1.2));
    return Array.from({ length: steps }, (_, step) => {
      const share = step / steps;
      return [x + (next[0] - x) * share, y + (next[1] - y) * share] as const;
    });
  });
  const dashes = dense.flatMap(([x, y], index): readonly Part[] => {
    const next = dense[index + 1];
    return next && index % 4 < 2
      ? [bar([x, y, 0], [next[0], next[1], 0], 1.3, "#ffffff", { finish: "glow" })]
      : [];
  });
  return put(
    assemble(
      [...dashes, post([5, 5, 0.3], [0, 0.1, 0], "#ffd58a", { finish: "glow", sides: 32 })],
      finishes,
    ),
    [31, 0, 3],
    { turn: 0.3, size: 1.35 },
  );
}

/** The road breaks off, and a sign says so. */
function roadEnd({ finishes }: Set): Group {
  const texture = drawnTexture(128, 128, (pen) => {
    pen.fillStyle = "#1b262b";
    pen.font = "800 96px 'Helvetica Neue', sans-serif";
    pen.textAlign = "center";
    pen.textBaseline = "middle";
    pen.fillText("?", 64, 70);
  });
  const sign = assemble(
    [post([0.8, 0.8, 24], [0, 0, 0], "#90a4a9", { finish: "metal" })],
    finishes,
  );
  const board = assemble([box([18, 18, 1.2], [0, -9, 0], "#ffb93b", { bevel: 0.5 })], finishes);
  board.rotation.z = Math.PI / 4;
  const mark = new Mesh(
    new PlaneGeometry(15, 15),
    new MeshStandardMaterial({ map: texture, transparent: true, roughness: 0.6 }),
  );
  mark.position.z = 0.8;
  const face = together(board, mark);
  face.position.set(0, 32, 0.6);
  sign.add(face);
  const boards = barricade(finishes, stripedBoard());
  boards.lamps.forEach(({ material }) => (material.emissiveIntensity = 2.6));
  const jagged = (z: number, depth: number, y: number, color: string) =>
    slice(
      [
        [0, 0],
        [9, 0],
        [4, -1.6],
        [11, -3],
        [3, -5],
        [0, -5],
      ],
      depth,
      [18, y, z],
      color,
    );
  const rubble = [
    [34, -8, -30, 9],
    [44, -14, -4, 7],
    [36, -12, 22, 8],
    [58, -20, 10, 5],
    [54, -17, -22, 6],
    [72, -25, -6, 4],
  ].map(([x, y, z, size], index) =>
    box([size!, 3.4, size! * 0.8], [x!, y!, z!], index % 2 ? PAVING : ASPHALT, {
      turn: [0.4 - index * 0.17, index, 0.3 - index * 0.1],
      bevel: 0.5,
    }),
  );
  return together(
    assemble(
      [
        jagged(-63, 34, 0, PAVING),
        jagged(-26, 20, 0, PAVING),
        jagged(-6, 19, 0, PAVING),
        jagged(14, 30, -3, ASPHALT),
        ...rubble,
      ],
      finishes,
    ),
    put(sign, [-6, 0, 4], { turn: 0.2 }),
    put(boards.group, [6, -3, 28], { turn: Math.PI / 2 - 0.3, size: 0.9 }),
  );
}

const VIEW = { angle: 0.3, elevation: 0.3, margin: 0.01 } as const;
const picture = (build: (set: Set) => readonly Group[]): Shoot => ({
  width: 960,
  height: 480,
  view: VIEW,
  night: 0.4,
  build: (set) => {
    // All of them fit the same frame, so that one can lie over another.
    const frame = put(
      assemble([box([188, 58, 110], [0, -8, -9], "#fff")], set.finishes),
      [0, 0, 0],
    );
    frame.visible = false;
    return { all: together(...build(set), frame), fit: frame };
  },
});
const whole = (set: Set, lights: readonly number[]) => [
  assemble(street(94), set.finishes),
  ...homes(set, BLOCKS),
  ...LAMP_XS.map((x, index) => lamp(set, x, lights[index]!)),
  put(buildTree(set.finishes, 3, 0.5).group, [-34, 0, -14], { size: 0.62 }),
];

export const STATES: Readonly<Record<string, Shoot>> = {
  "state-empty": picture((set) => [...whole(set, [1, 1, 1]), emptySpot(set)]),
  "state-error": picture((set) => whole(set, [1, 0, 1])),
  "state-error-lit": picture((set) => whole(set, [1, 1, 1])),
  "state-missing": picture((set) => [
    assemble(street(18), set.finishes),
    ...homes(set, BLOCKS.slice(0, 2)),
    lamp(set, -62, 1),
    put(buildTree(set.finishes, 3, 0.5).group, [-34, 0, -14], { size: 0.62 }),
    roadEnd(set),
  ]),
};
