import { Group, Mesh, MeshBasicMaterial, PlaneGeometry, Color } from "three";
import { LEVEL, RAMP_LENGTH, STREETS } from "@/components/home/street-ride";
import { CURB, type Ramp } from "@/components/home/story-path";
import {
  assemble,
  bar,
  box,
  drawnTexture,
  lump,
  post,
  type Finishes,
  type Part,
} from "./street-kit";
import type { Block } from "./street-homes";

// What only the street seen from the side has: its ground, the clinic at its end, and the crew's
// concrete truck. The trip runs along x at z = 0, with buildings behind it and the road in front.

/** One unit of the flat drawing in units of the models: both step down the same curb. */
export const SCALE = CURB / (LEVEL.road - LEVEL.sidewalk);
/** The building line and the curb, on either side of the traveller. */
export const SIDEWALK = { back: -22, front: 22 } as const;
const ENDS = { from: -150, to: 520 } as const;
export const CORNER_SIZE = 36;
export const CROSSINGS = STREETS.map(({ from, to }) => ({ from: from * SCALE, to: to * SCALE }));

const ASPHALT = "#223038";
const PAVING = "#6f8589";
const CURBSTONE = "#a3b3b3";
const PAINT = "#dfe8e4";

/** The two ramps of each crossing. The near one is missing until the crew has been. */
export const SIDE_RAMPS: readonly { readonly near: Ramp; readonly far: Ramp }[] = CROSSINGS.map(
  ({ from, to }) => {
    const shape = { axis: "x", middle: 0, run: RAMP_LENGTH * SCALE, halfWidth: 11 } as const;
    return {
      near: { ...shape, edge: from, inland: -1 },
      far: { ...shape, edge: to, inland: 1 },
    };
  },
);

export const isSideStreet = (x: number, z: number) =>
  z > SIDEWALK.front || CROSSINGS.some(({ from, to }) => x > from && x < to);

/** Sidewalks, yards, road and paint. `hasCrossings` cuts the two side streets through them. */
export function buildSideGround(finishes: Finishes, hasCrossings: boolean): Group {
  const depth = SIDEWALK.front - SIDEWALK.back;
  const cuts = hasCrossings ? CROSSINGS : [];
  const blocks = [...cuts, null].map((cut, index) => ({
    from: cuts[index - 1]?.to ?? ENDS.from,
    to: cut?.from ?? ENDS.to,
    // The corner squares are made apart, so that their curbs can sink.
    left: index > 0 ? CORNER_SIZE : 0,
    right: cut ? CORNER_SIZE : 0,
  }));
  const span = (from: number, to: number) => [to - from, (from + to) / 2] as const;
  const [width, middle] = span(ENDS.from, ENDS.to);
  return assemble(
    [
      box([width, 1, 520], [middle, -CURB - 1, -40], ASPHALT),
      ...blocks.flatMap(({ from, to, left, right }) => {
        const [whole, at] = span(from, to);
        const [paved, pavedAt] = span(from + left, to - right);
        return [
          box([paved, CURB, depth], [pavedAt, -CURB, 0], PAVING, { finish: "paving" }),
          box([paved, CURB + 0.2, 3], [pavedAt, -CURB, SIDEWALK.front - 1.4], CURBSTONE),
          box([whole, CURB, 230], [at, -CURB, SIDEWALK.back - 115], "#24564a"),
        ];
      }),
      ...cuts.flatMap(({ from, to }) => [
        ...[0, 1, 2, 3].map((index) =>
          box([4.2, 0.25, 32], [from + 4.6 + index * 7.1, -CURB, 0], PAINT),
        ),
        ...[0, 1, 2, 3, 4, 5].map((index) =>
          box([1.2, 0.25, 11], [(from + to) / 2, -CURB, -36 - index * 24], PAINT),
        ),
      ]),
      ...Array.from({ length: 26 }, (_, index) =>
        box([13, 0.25, 1.6], [ENDS.from + 13 + index * 26, -CURB, 58], PAINT),
      ),
    ],
    finishes,
  );
}

/** Brick buildings along the street and, farther back, the city behind it. */
export const RIDE_BLOCKS: readonly Block[] = [
  { x: -100, y: -92, width: 92, depth: 70, height: 84, style: 3 },
  { x: 143, y: -92, width: 68, depth: 70, height: 84, style: 2, roof: 1 },
  { x: 344, y: -92, width: 92, depth: 70, height: 82, style: 4, roof: 0 },
  { x: -66, y: -206, width: 92, depth: 80, height: 118, style: 0 },
  { x: 40, y: -216, width: 66, depth: 80, height: 134, style: 5, roof: 2 },
  { x: 146, y: -210, width: 66, depth: 80, height: 150, style: 1 },
  { x: 252, y: -206, width: 84, depth: 80, height: 118, style: 3, roof: 0 },
  { x: 352, y: -212, width: 92, depth: 80, height: 134, style: 2 },
  // Far off, where the two side streets lead.
  { x: 40, y: -440, width: 104, depth: 60, height: 150, style: 4 },
  { x: 148, y: -440, width: 104, depth: 60, height: 118, style: 3 },
];
export const TRIP_BLOCKS: readonly Block[] = [
  { x: 6, y: -92, width: 70, depth: 70, height: 66, style: 2, roof: 1 },
  { x: -104, y: -92, width: 92, depth: 70, height: 84, style: 3, roof: 0 },
  { x: 366, y: -92, width: 92, depth: 70, height: 84, style: 4, roof: 0 },
  { x: -40, y: -206, width: 92, depth: 80, height: 118, style: 0 },
  { x: 66, y: -216, width: 66, depth: 80, height: 102, style: 5 },
  { x: 146, y: -210, width: 80, depth: 80, height: 134, style: 1 },
  { x: 240, y: -206, width: 76, depth: 80, height: 102, style: 3 },
  { x: 330, y: -212, width: 92, depth: 80, height: 118, style: 2 },
];

const GLASS_DARK = new Color("#143444");
const GLASS_LIT = new Color("#ffd58a").multiplyScalar(1.2);
const WHITE = "#eef3ee";
const TEAL = "#3f9c94";
/** Its middle along the street. */
export const CLINIC_AT = 303;
const FRONT = SIDEWALK.back;
/** Where the round sign is, for a badge drawn over it. */
export const SIGN_AT = { x: CLINIC_AT, y: 61, z: FRONT + 4 } as const;

export type Clinic = {
  readonly group: Group;
  /** Each from 0 to 1: how lit it is, how far its doors stand open, how far its sign has turned. */
  readonly play: (lit: number, open: number, spin: number) => void;
};

/** The place the trip leads to: ribbon windows, a canopy, sliding doors and a round sign. */
export function buildClinic(finishes: Finishes, name: string | null): Clinic {
  const [wide, tall, deep] = [70, 46, 64];
  const cz = FRONT - deep / 2;
  const planter = (x: number): readonly Part[] => [
    box([13, 4, 5], [x, 0, FRONT + 5], "#c9bda8", { finish: "stone", bevel: 0.4 }),
    ...[-4, 0, 4].map((dx, index) => lump(3, [x + dx, 5.4, FRONT + 5], "#4c9f78", index + x)),
  ];
  const group = assemble(
    [
      box([wide, tall, deep], [CLINIC_AT, 0, cz], WHITE, { finish: "stone", bevel: 1.2 }),
      box([wide + 2, 3, deep + 2], [CLINIC_AT, 0, cz], "#7f9193", { bevel: 0.4 }),
      box([wide + 3, 3, deep + 3], [CLINIC_AT, tall - 1, cz], TEAL, { bevel: 0.6 }),
      box([wide + 1.4, 2.4, deep + 1.4], [CLINIC_AT, 25.4, cz], TEAL, { bevel: 0.4 }),
      // The entrance tower, with the sign on it.
      box([28, 74, 12], [CLINIC_AT, 0, FRONT - 3.6], TEAL, { bevel: 1 }),
      box([30, 2.4, 14], [CLINIC_AT, 74, FRONT - 3.6], WHITE, { bevel: 0.6 }),
      post([10.4, 10.4, 1.6], [CLINIC_AT, SIGN_AT.y, FRONT + 2], WHITE, {
        turn: [Math.PI / 2, 0, 0],
        sides: 40,
      }),
      // The canopy over the way in.
      box([38, 2.2, 17], [CLINIC_AT, 30, FRONT + 8], WHITE, { bevel: 0.7 }),
      box([38.6, 0.8, 17.6], [CLINIC_AT, 29.6, FRONT + 8], "#ffd58a", { finish: "glow" }),
      ...[-17, 17].map((dx) =>
        post([0.9, 0.9, 30], [CLINIC_AT + dx, 0, FRONT + 14.6], "#c9d6d8", { finish: "metal" }),
      ),
      box([22, 26, 1], [CLINIC_AT, 0.4, FRONT + 2.2], "#22363e", { bevel: 0.3 }),
      ...planter(CLINIC_AT - 26),
      ...planter(CLINIC_AT + 26),
      box([12, 7, 14], [CLINIC_AT - 20, tall + 2, cz - 6], "#90a4a9", {
        finish: "metal",
        bevel: 0.6,
      }),
    ],
    finishes,
  );
  const glass = new MeshBasicMaterial({ color: GLASS_DARK, toneMapped: false });
  const pane = (w: number, h: number, x: number, y: number, z: number, isSide = false) => {
    const mesh = new Mesh(new PlaneGeometry(w, h), glass);
    mesh.position.set(x, y, z);
    if (isSide) mesh.rotation.y = Math.PI / 2;
    group.add(mesh);
  };
  for (const y of [15, 36]) {
    for (const side of [-1, 1]) {
      for (const at of [0, 1]) pane(8.4, 12, CLINIC_AT + side * (19.4 + at * 9.6), y, FRONT + 0.2);
    }
    for (const at of [0, 1, 2, 3, 4])
      pane(9.6, 12, CLINIC_AT + 35.2, y, FRONT - 8 - at * 11.6, true);
  }
  pane(18, 23, CLINIC_AT, 12.4, FRONT + 2.9);
  const doors = [-1, 1].map((side) => {
    const door = assemble(
      [
        box([9, 23, 0.7], [0, 0.8, 0], "#9cc7cf", { finish: "metal" }),
        box([0.8, 9, 1.2], [side * -3.2, 8, 0.4], "#22363e"),
      ],
      finishes,
    );
    group.add(door);
    return { door, side };
  });
  const sign = new Group();
  sign.position.set(SIGN_AT.x, SIGN_AT.y, SIGN_AT.z);
  if (name) {
    const cross = assemble(
      [
        box([4, 12, 1.4], [0, -6, 0], "#e2654f", { bevel: 0.3 }),
        box([12, 4, 1.4], [0, -2, 0], "#e2654f", { bevel: 0.3 }),
      ],
      finishes,
    );
    sign.add(cross, lettering(name));
  }
  group.add(sign);
  return {
    group,
    play(lit, open, spin) {
      glass.color.copy(GLASS_DARK).lerp(GLASS_LIT, lit);
      doors.forEach(({ door, side }) =>
        door.position.set(CLINIC_AT + side * (4.6 + open * 8.4), 0, FRONT + 3.5),
      );
      sign.children[0]?.rotation.set(0, spin * Math.PI * 2, 0);
    },
  };
}

function lettering(words: string): Mesh {
  const texture = drawnTexture(256, 64, (pen) => {
    pen.fillStyle = "#ffffff";
    pen.font = "800 44px 'Hubot Sans', 'Helvetica Neue', sans-serif";
    pen.textAlign = "center";
    pen.textBaseline = "middle";
    pen.fillText(words, 128, 34, 250);
  });
  const board = new Mesh(
    new PlaneGeometry(26, 6.5),
    new MeshBasicMaterial({ map: texture, transparent: true, toneMapped: false }),
  );
  board.position.set(0, -18, 0);
  return board;
}

export type Truck = {
  readonly group: Group;
  /** Turns the drum and flashes the beacon. */
  readonly work: (time: number) => void;
};

/** The crew's concrete truck, its nose toward -x. */
export function buildTruck(finishes: Finishes): Truck {
  const [yellow, dark, steel] = ["#ffb93b", "#1b262b", "#c9d6d8"];
  const wheels = [-17, 6, 16].flatMap((x) =>
    [-7.4, 7.4].flatMap((z) => [
      post([4.2, 4.2, 3], [x, 4.2, z - 1.5], dark, { turn: [Math.PI / 2, 0, 0] }),
      post([2, 2, 3.3], [x, 4.2, z - 1.6], steel, { turn: [Math.PI / 2, 0, 0], finish: "metal" }),
    ]),
  );
  const group = assemble(
    [
      box([46, 3, 12], [1, 4.6, 0], dark, { bevel: 0.6 }),
      box([13, 17, 17], [-16.5, 5, 0], yellow, { bevel: 2.4 }),
      box([4, 7.4, 15], [-21.6, 13, 0], "#17303c", { bevel: 1.2, finish: "metal" }),
      box([7, 6.6, 17.4], [-16.6, 13.2, 0], "#17303c", { bevel: 1, finish: "metal" }),
      box([1.6, 3, 15], [-23.4, 4.4, 0], steel, { bevel: 0.5, finish: "metal" }),
      ...[-5.4, 5.4].map((z) => box([0.8, 2, 3], [-24, 8.4, z], "#fff1cf", { finish: "glow" })),
      ...[-5.4, 5.4].map((z) => box([0.8, 1.8, 3], [24, 6.4, z], "#ff4b3a", { finish: "glow" })),
      box([2, 14, 11], [-7.4, 7, 0], steel, { bevel: 0.4 }),
      box([3, 19, 3], [19, 7, 4.4], steel, { bevel: 0.4 }),
      box([3, 19, 3], [19, 7, -4.4], steel, { bevel: 0.4 }),
      // The hopper and the chute.
      post([5, 2.4, 6], [21, 25, 0], yellow),
      bar([22, 17, 0], [29, 8, 0], 3, steel, { finish: "metal" }),
      ...wheels,
    ],
    finishes,
  );
  const drum = assemble(
    [
      post([8.6, 5, 9], [0, 0, 0], WHITE, { sides: 24 }),
      post([8.6, 8.6, 8], [0, 9, 0], WHITE, { sides: 24 }),
      post([4, 8.6, 10], [0, 17, 0], WHITE, { sides: 24 }),
      // Three blades that wind up its side.
      ...[0, 1, 2].flatMap((blade) =>
        [0, 1, 2, 3].map((step) => {
          const point = (at: number) => {
            const angle = (blade / 3) * Math.PI * 2 + at * 0.62;
            return [Math.cos(angle) * 8.8, 8 + at * 2.6, Math.sin(angle) * 8.8] as const;
          };
          return bar(point(step), point(step + 1), 1.5, "#e2654f");
        }),
      ),
    ],
    finishes,
  );
  const tilt = new Group();
  tilt.add(drum);
  tilt.position.set(-6.6, 14.4, 0);
  tilt.rotation.z = -Math.PI / 2 + 0.3;
  const lamp = new MeshBasicMaterial({ color: "#ff9d1f", toneMapped: false });
  const beacon = new Mesh(post([1.3, 1.7, 2.6], [-16, 21.6, 0], "#ffffff").geometry, lamp);
  group.add(tilt, beacon);
  return {
    group,
    work(time) {
      drum.rotation.y = time * 2.6;
      lamp.color.set("#ff9d1f").multiplyScalar(Math.sin(time * 9) > 0 ? 1.5 : 0.35);
    },
  };
}
