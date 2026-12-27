import { Group, Mesh, MeshBasicMaterial, PlaneGeometry, type Object3D } from "three";
import { seededRandom } from "@/lib/random";
import {
  assemble,
  ball,
  bar,
  box,
  drawnTexture,
  post,
  slice,
  type Finishes,
  type Part,
} from "./street-kit";

// The library at the end of the trip: steps and a ramp, six fluted columns, a pediment with an
// open book, and bronze doors that swing open on lit shelves.

const LIMESTONE = "#efe6d6";
const SHADED_STONE = "#d8cdba";
const COPPER = "#5fa795";
const BRONZE = "#7a5430";
const MIDDLE = 444;
const FLOOR = 6;
const FRONT = 124;
const COLUMN_FOOT = FLOOR + 1.4;
const COLUMN_TOP = 43;
const PORTICO_Z = 133;
const COLUMNS_X = [401, 418, 435, 453, 470, 487] as const;
export const BOOK_COLORS = [
  "#e2654f",
  "#ffb93b",
  "#4fae9b",
  "#5d8fd1",
  "#f1e4c8",
  "#a86fb0",
] as const;

function column(x: number): readonly Part[] {
  const flutes = 14;
  const shaft = post(
    [2.35, 2.85, COLUMN_TOP - COLUMN_FOOT - 3],
    [x, COLUMN_FOOT, PORTICO_Z],
    LIMESTONE,
    {
      sides: flutes * 2,
    },
  );
  // Every second edge is pushed in, which cuts the flutes.
  const position = shaft.geometry.getAttribute("position");
  for (let index = 0; index < position.count; index += 1) {
    const [dx, dz] = [position.getX(index) - x, position.getZ(index) - PORTICO_Z];
    const edge = Math.round((Math.atan2(dx, dz) / Math.PI) * flutes);
    if (Math.abs(edge) % 2)
      position.setXYZ(index, x + dx * 0.86, position.getY(index), PORTICO_Z + dz * 0.86);
  }
  shaft.geometry.computeVertexNormals();
  return [
    shaft,
    box([7.4, 1.2, 7.4], [x, FLOOR, PORTICO_Z], LIMESTONE, { bevel: 0.3 }),
    post([2.9, 3.4, 1.2], [x, FLOOR + 1.1, PORTICO_Z], LIMESTONE),
    post([3.7, 2.4, 1.8], [x, COLUMN_TOP - 3.2, PORTICO_Z], LIMESTONE),
    box([8, 1.6, 8], [x, COLUMN_TOP - 1.6, PORTICO_Z], LIMESTONE, { bevel: 0.3 }),
  ];
}

const steps = [0, 1, 2, 3].map((index) =>
  box(
    [104 - index * 2, 1.5, 34 - index * 4],
    [MIDDLE, index * 1.5, 125 + index * -0.5],
    index % 2 ? LIMESTONE : SHADED_STONE,
    {
      bevel: 0.25,
    },
  ),
);

/** The step-free way in, with a rail on each side. */
function entranceRamp(): readonly Part[] {
  const [left, right, foot, head] = [476, 488, 160, 134];
  const side = [
    [0, 0],
    [foot - head, 0],
    [0, FLOOR],
  ] as const;
  const rails = [left + 0.6, right - 0.6].flatMap((x) => [
    bar([x, 7.4, foot], [x, FLOOR + 7.4, head], 0.8, "#c9d6d8", { finish: "metal" }),
    ...[0, 0.5, 1].map((share) => {
      const z = foot + (head - foot) * share;
      return bar([x, FLOOR * share, z], [x, FLOOR * share + 7.4, z], 0.7, "#c9d6d8", {
        finish: "metal",
      });
    }),
  ]);
  return [
    slice(side, right - left, [right, 0, head], SHADED_STONE, {
      finish: "stone",
      turn: [0, -Math.PI / 2, 0],
    }),
    ...rails,
  ];
}

function sideWindows(): readonly Part[] {
  const wall = 488;
  return [56, 71, 86, 101].flatMap((z) => [
    box([1.6, 24, 9], [wall, 14, z], SHADED_STONE, { bevel: 0.3 }),
    box([2, 20, 6], [wall, 15.5, z], "#e9a94e", { finish: "glow" }),
    ...[-1, 1].map((side) => box([2.6, 20, 0.6], [wall, 15.5, z + side], LIMESTONE)),
    ...[22, 29].map((y) => box([2.6, 0.6, 6], [wall, y, z], LIMESTONE)),
    box([3, 1.4, 11], [wall, 12.8, z], LIMESTONE, { bevel: 0.3 }),
    box([3, 1.8, 11], [wall, 38, z], LIMESTONE, { bevel: 0.3 }),
  ]);
}

function pediment(): readonly Part[] {
  const [half, rise, base] = [53, 19, 50.5];
  const gable = [
    [-half, 0],
    [half, 0],
    [0, rise],
  ] as const;
  const inner = [
    [-half + 9, 1.8],
    [half - 9, 1.8],
    [0, rise - 3.4],
  ] as const;
  const back = 44;
  const slope = Math.atan2(rise, half);
  const roofs = [-1, 1].map((side) =>
    box(
      [Math.hypot(half, rise) + 3, 1.6, PORTICO_Z + 9 - back + 2],
      [MIDDLE + (side * half) / 2, base + rise / 2 - 0.1, (back + PORTICO_Z + 9) / 2],
      COPPER,
      { turn: [0, 0, -side * slope], bevel: 0.4 },
    ),
  );
  const seams = [-1, 1].flatMap((side) =>
    [0.16, 0.32, 0.48, 0.64, 0.8, 0.96].map((share) => {
      const [x, y] = [MIDDLE + side * half * share, base + rise * (1 - share) + 1.9];
      return bar([x, y, back], [x, y, PORTICO_Z + 9], 0.9, "#7fc2ae");
    }),
  );
  // An open book, carved over the door.
  const book = [-1, 1].map((side) =>
    box([9, 1, 6.6], [MIDDLE + side * 4.4, base + 4.4, PORTICO_Z + 7.4], LIMESTONE, {
      turn: [Math.PI / 2, 0, side * 0.16],
      bevel: 0.3,
    }),
  );
  return [
    slice(gable, PORTICO_Z + 7 - back, [MIDDLE, base, back], LIMESTONE),
    slice(inner, 0.4, [MIDDLE, base, PORTICO_Z + 7], "#a9b6b0"),
    ...roofs,
    ...seams,
    ...book,
    ball(2.2, [MIDDLE, base + rise + 3.4, PORTICO_Z + 7], "#ffcf74", { finish: "metal" }),
  ];
}

function nameOver(): Object3D {
  const texture = drawnTexture(1024, 80, (pen) => {
    pen.fillStyle = "#4c4335";
    pen.font = "700 62px Georgia, serif";
    pen.textAlign = "center";
    pen.textBaseline = "middle";
    pen.letterSpacing = "22px";
    pen.fillText("PUBLIC LIBRARY", 512, 44);
  });
  const sign = new Mesh(
    new PlaneGeometry(76, 5.9),
    new MeshBasicMaterial({ map: texture, transparent: true }),
  );
  sign.position.set(MIDDLE, 46.6, PORTICO_Z + 6.15);
  return sign;
}

/** What stands behind the doors: shelves of books, lit from inside. */
function shelves(): Object3D {
  const texture = drawnTexture(256, 384, (pen) => {
    const random = seededRandom(11);
    pen.fillStyle = "#ffd27d";
    pen.fillRect(0, 0, 256, 384);
    for (let shelf = 0; shelf < 5; shelf += 1) {
      const floor = 72 + shelf * 76;
      let x = 6;
      while (x < 244) {
        const [width, height] = [9 + random() * 12, 38 + random() * 22];
        pen.fillStyle = BOOK_COLORS[Math.floor(random() * BOOK_COLORS.length)]!;
        pen.fillRect(x, floor - height, width - 1.5, height);
        x += width;
      }
      pen.fillStyle = "#6b4526";
      pen.fillRect(0, floor, 256, 7);
    }
  });
  const inside = new Mesh(
    new PlaneGeometry(16, 25),
    new MeshBasicMaterial({ map: texture, toneMapped: false }),
  );
  inside.position.set(MIDDLE, FLOOR + 12.5, FRONT + 0.3);
  return inside;
}

export type Library = {
  readonly group: Group;
  /** 0 shut, 1 wide open. */
  readonly openDoors: (share: number) => void;
};

export function buildLibrary(finishes: Finishes): Library {
  const parts: readonly Part[] = [
    ...steps,
    ...entranceRamp(),
    box([88, 38, 76], [MIDDLE, FLOOR, 86], LIMESTONE, { finish: "stone" }),
    box([92, 3, 80], [MIDDLE, FLOOR - 0.2, 85], SHADED_STONE, { bevel: 0.5 }),
    ...COLUMNS_X.flatMap(column),
    // The beam the columns carry, with a cornice that overhangs it.
    box([100, 6.4, 96], [MIDDLE, COLUMN_TOP, 91], LIMESTONE, { bevel: 0.4 }),
    box([106, 2, 100], [MIDDLE, COLUMN_TOP + 6, 91.5], LIMESTONE, { bevel: 0.5 }),
    ...pediment(),
    ...sideWindows(),
    box([21, 30, 1.6], [MIDDLE, FLOOR, FRONT - 0.7], SHADED_STONE, { bevel: 0.4 }),
    box([23, 2, 3], [MIDDLE, FLOOR + 28, FRONT + 0.4], LIMESTONE, { bevel: 0.4 }),
    ...[-26, 26].flatMap((dx) => [
      box([9, 19, 1], [MIDDLE + dx, FLOOR + 6, FRONT - 0.2], SHADED_STONE),
      box([6.6, 16.4, 1], [MIDDLE + dx, FLOOR + 7.3, FRONT + 0.1], "#e9a94e", { finish: "glow" }),
      box([0.7, 16.4, 1.4], [MIDDLE + dx, FLOOR + 7.3, FRONT + 0.2], LIMESTONE),
      box([6.6, 0.7, 1.4], [MIDDLE + dx, FLOOR + 15, FRONT + 0.2], LIMESTONE),
    ]),
  ];
  const group = new Group();
  group.position.set(MIDDLE, 0, 90);
  const body = assemble(parts, finishes, [MIDDLE, 0, 90]);
  body.position.set(0, 0, 0);
  const doors = [-1, 1].map((side) => {
    const hinge = MIDDLE + side * 8;
    const middle = MIDDLE + side * 4;
    const door = assemble(
      [
        box([7.8, 25, 0.9], [middle, FLOOR, FRONT + 1.2], BRONZE, { bevel: 0.2, finish: "metal" }),
        ...[2, 9.6, 17.2].map((y) =>
          box([5.4, 6, 0.6], [middle, FLOOR + y, FRONT + 1.7], "#96683c", {
            bevel: 0.2,
            finish: "metal",
          }),
        ),
        ball(0.6, [MIDDLE + side * 1.2, FLOOR + 12, FRONT + 2.4], "#ffd27d", { finish: "metal" }),
      ],
      finishes,
      [hinge, 0, FRONT + 1.2],
    );
    door.position.x -= MIDDLE;
    door.position.z -= 90;
    return { door, side };
  });
  const [sign, inside] = [nameOver(), shelves()];
  for (const flat of [sign, inside]) {
    flat.position.x -= MIDDLE;
    flat.position.z -= 90;
  }
  group.add(body, sign, inside, ...doors.map(({ door }) => door));
  return {
    group,
    openDoors: (share) =>
      doors.forEach(({ door, side }) => door.rotation.set(0, side * share * 1.75, 0)),
  };
}

export const LIBRARY_DOOR = { x: MIDDLE, y: FLOOR + 14, z: FRONT + 6 } as const;
