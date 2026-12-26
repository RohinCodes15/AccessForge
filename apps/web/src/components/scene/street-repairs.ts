import { Group, Mesh, MeshStandardMaterial, RepeatWrapping, type Object3D } from "three";
import { STORY_BARRIERS } from "@/components/home/block-story";
import { CURB, rampOf, type Ramp, type StoryRamp } from "@/components/home/story-path";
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

// What is wrong with the street and what puts it right: barricades with a flashing lamp where a
// ramp is missing, a slab heaved up by a root, raised-dome panels, and a fresh slab.

const ORANGE = "#f26a2e";
const STEEL = "#cfd9da";
const SAFETY_YELLOW = "#ffb92e";
const WORN_RED = "#8a5a4e";

const DOMES = { rows: 5, spacing: 2 } as const;
/** How far a panel of domes reaches up its ramp. */
const PANEL_RUN = DOMES.rows * DOMES.spacing + 1;

/** The panel of raised domes at the foot of a ramp, tilted to lie on it. */
export function buildDomes(finishes: Finishes, ramp: Ramp, isWorn = false): Group {
  const color = isWorn ? WORN_RED : SAFETY_YELLOW;
  const { rows, spacing } = DOMES;
  const columns = ramp.halfWidth - 1;
  const parts: readonly Part[] = [
    box([columns * spacing + 1.6, 0.5, PANEL_RUN], [0, 0, 0], color, { bevel: 0.2 }),
    ...Array.from({ length: rows * columns }, (_, index) =>
      post(
        [0.42, 0.66, 0.5],
        [
          ((index % columns) - (columns - 1) / 2) * spacing,
          0.45,
          (Math.floor(index / columns) - (rows - 1) / 2) * spacing,
        ],
        color,
        { sides: 10 },
      ),
    ),
  ];
  const panel = assemble(parts, finishes);
  const inland = 1.4 + PANEL_RUN / 2;
  const along = ramp.edge + ramp.inland * inland;
  const slope = Math.atan2(CURB, ramp.run);
  panel.rotation.x = -slope;
  const holder = new Group();
  holder.add(panel);
  // Turned so that its far edge points up the ramp.
  holder.rotation.y =
    ramp.axis === "y" ? (ramp.inland > 0 ? 0 : Math.PI) : (ramp.inland * Math.PI) / 2;
  holder.position.set(
    ramp.axis === "x" ? along : ramp.middle,
    -CURB * (1 - inland / ramp.run) + 0.05,
    ramp.axis === "x" ? ramp.middle : along,
  );
  return holder;
}

/** Slanted orange and white, as on the boards of a road barricade. */
export function stripedBoard(): MeshStandardMaterial {
  const texture = drawnTexture(128, 64, (pen) => {
    pen.fillStyle = "#fff6ea";
    pen.fillRect(0, 0, 128, 64);
    pen.fillStyle = ORANGE;
    for (const x of [-64, 0, 64, 128]) {
      pen.beginPath();
      pen.moveTo(x, 64);
      pen.lineTo(x + 32, 64);
      pen.lineTo(x + 96, 0);
      pen.lineTo(x + 64, 0);
      pen.fill();
    }
  });
  texture.wrapS = RepeatWrapping;
  texture.repeat.set(2, 1);
  return new MeshStandardMaterial({ map: texture, roughness: 0.45 });
}

export type Marker = {
  readonly group: Group;
  readonly lamps: readonly Mesh<Mesh["geometry"], MeshStandardMaterial>[];
};

/** A folding barricade: two A-frames, three striped boards and an amber lamp on each end. */
export function barricade(finishes: Finishes, stripes: MeshStandardMaterial): Marker {
  const wide = 25;
  const frame = [-1, 1].flatMap((side) => {
    const x = side * (wide / 2 - 2.5);
    return [
      ...[-1, 1].map((lean) =>
        bar([x, 0, lean * 5], [x, 17.4, lean * 0.6], 1.2, STEEL, { finish: "metal" }),
      ),
      bar([x, 5, -3.7], [x, 5, 3.7], 0.7, STEEL, { finish: "metal" }),
      box([3.4, 1, 13], [x, -0.1, 0], "#2a3438", { bevel: 0.4 }),
      box([2.6, 1.6, 2.6], [x, 17, 0], "#2a3438", { bevel: 0.3 }),
    ];
  });
  const group = assemble(frame, finishes);
  for (const [y, z] of [
    [12.6, 1.9],
    [7.8, 3.2],
  ] as const) {
    for (const side of [1, -1]) {
      const { geometry } = box([wide, 4, 0.7], [0, y, 0], "#ffffff");
      const board = new Mesh(geometry, stripes);
      board.position.z = side * z;
      board.castShadow = true;
      group.add(board);
    }
  }
  const lamps = [-1, 1].map((side) => {
    const lamp = new Mesh(
      ball(1.9, [side * (wide / 2 - 2.5), 20.2, 0], "#ffffff").geometry,
      new MeshStandardMaterial({ color: "#c76a12", emissive: "#ff9d1f", emissiveIntensity: 0 }),
    );
    group.add(lamp);
    return lamp;
  });
  return { group, lamps };
}

export function cone(x: number, z: number): readonly Part[] {
  return [
    box([6.4, 0.9, 6.4], [x, 0, z], "#d9531f", { bevel: 0.3 }),
    post([0.7, 2.5, 11], [x, 0.8, z], ORANGE, { sides: 20 }),
    post([1.45, 1.8, 2.2], [x, 5, z], "#fff6ea", { sides: 20 }),
    post([0.98, 1.2, 1.4], [x, 8.6, z], "#fff6ea", { sides: 20 }),
  ];
}

/** One marker for each barrier, standing where the story puts it. */
export function buildMarkers(finishes: Finishes): readonly Marker[] {
  const stripes = stripedBoard();
  return STORY_BARRIERS.map(({ id }) => {
    if (id === "slab") {
      const group = assemble([...cone(-15, 9), ...cone(14, 14), ...cone(17, -9)], finishes);
      group.position.set(372, 0, 150);
      return { group, lamps: [] };
    }
    const ramp = rampOf(id);
    const marker = barricade(finishes, stripes);
    const along = ramp.edge + 9;
    marker.group.position.set(
      ramp.axis === "x" ? along : ramp.middle,
      0,
      ramp.axis === "x" ? ramp.middle : along,
    );
    marker.group.rotation.y = ramp.axis === "x" ? Math.PI / 2 : 0;
    return marker;
  });
}

const SLAB = { x: 372, z: 150, size: 26 } as const;

export type Slab = {
  readonly group: Group;
  /** 0 is cracked and lifted, 1 is new and level. */
  readonly mend: (share: number) => void;
};

/** A slab pushed up and split by a tree root, and the new one that replaces it. */
export function buildSlab(finishes: Finishes): Slab {
  const half = SLAB.size / 2;
  const crack = [
    [-half, -2],
    [-7, 2.4],
    [-2, -1.6],
    [4, 3],
    [8, -0.4],
    [half, 2.6],
  ] as const;
  const pieces = [
    [...crack, [half, half], [-half, half]],
    [...crack, [half, -half], [-half, -half]],
  ] as readonly (readonly (readonly [number, number])[])[];
  const group = new Group();
  group.position.set(SLAB.x, 0, SLAB.z);
  const halves = pieces.map((outline) => {
    const half = assemble(
      [slice(outline, 2.2, [0, 0, 0], "#9fb0b1", { finish: "stone", turn: [-Math.PI / 2, 0, 0] })],
      finishes,
    );
    group.add(half);
    return half;
  });
  const under = assemble(
    [box([SLAB.size + 1, 0.3, SLAB.size + 1], [0, 0, 0], "#1d2a2e")],
    finishes,
  );
  const root = assemble(
    [bar([-3, 0, -16], [3, 0.4, 0], 2.6, "#5a4030"), bar([3, 0.4, 0], [8, -0.4, 10], 2, "#5a4030")],
    finishes,
  );
  const fresh = assemble(
    [box([SLAB.size, 1, SLAB.size], [0, 0, 0], "#d6dedb", { finish: "stone", bevel: 0.35 })],
    finishes,
  );
  group.add(under, root, fresh);
  return {
    group,
    mend(share) {
      const gone = Math.min(1, share / 0.4);
      const laid = Math.max(0, (share - 0.35) / 0.65);
      halves.forEach((piece, index) => {
        const side = index ? -1 : 1;
        piece.rotation.set(side * -0.24, 0, index ? 0.05 : -0.03);
        // The halves are lifted out to either side.
        piece.position.set(0, 2.4 + Math.sin(gone * Math.PI) * 14, side * gone * 26);
        piece.scale.setScalar(Math.max(0.001, 1 - gone ** 3));
        piece.visible = gone < 1;
      });
      root.visible = gone < 1;
      under.visible = laid < 1;
      fresh.visible = laid > 0;
      fresh.position.y = (1 - laid) ** 2 * 26;
    },
  };
}

/** Marks a missing ramp: the curb that stands in the way, edged in light. */
export function buildCurbGlow(id: StoryRamp["id"], finishes: Finishes): Object3D {
  const ramp = rampOf(id);
  const wide = ramp.halfWidth * 2 + 10;
  const [x, z] =
    ramp.axis === "x" ? [ramp.edge + 1.3, ramp.middle] : [ramp.middle, ramp.edge + 1.3];
  const size = ramp.axis === "x" ? ([2.4, 0.5, wide] as const) : ([wide, 0.5, 2.4] as const);
  return assemble([box(size, [x, 0, z], "#ff8b78", { finish: "glow" })], finishes);
}
