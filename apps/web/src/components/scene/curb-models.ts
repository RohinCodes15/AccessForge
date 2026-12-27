import { MathUtils, type Group, type Object3D } from "three";
import { CURB, type Ramp } from "@/components/home/story-path";
import type { Severity } from "@/lib/barriers";
import type { StageLook } from "@/lib/repair-stage";
import { buildTruck, type Truck } from "./side-models";
import { buildTree } from "./street-greenery";
import { buildCorner, type Corner } from "./street-ground";
import { assemble, bar, box, slice, type Finishes, type Part } from "./street-kit";
import { barricade, buildDomes, buildSlab, cone, stripedBoard } from "./street-repairs";

// A block cut out of the street, with one barrier on it or the repair that takes its place. The
// barrier maps stand it on the ground, and scripts/pictures takes the still pictures of it.

export type CurbLook = StageLook;
export type CurbOptions = {
  /** How bad the barrier is, 1 to 5. */
  readonly level?: Severity;
  /** Who is at work: the crew has yet to start, or has left it for someone to check. */
  readonly crew?: "coming" | "leaving";
  /** Without the ground under the street, and without a tree. */
  readonly isThin?: boolean;
};

export const USUAL_LEVEL = 3;
/** What each level does to a barrier. The third is the usual one. */
export const LEVELS = {
  /** How deep the road lies under the sidewalk, against an ordinary curb. */
  drop: [0.3, 0.65, 1, 1.3, 1.6],
  /** How far broken slabs stand up. */
  heave: [0.25, 0.6, 1, 1.5, 2.1],
  /** Where the paving ends. */
  end: [26, 14, 2, -12, -26],
  /** How high the slope climbs. */
  rise: [4, 9, 15, 21, 27],
} as const;
const TRUCK_SIZE = 0.62;
export const at = (values: readonly number[], level: Severity) => values[level - 1]!;

const [PAVING, CURBSTONE, ASPHALT] = ["#6f8589", "#a3b3b3", "#2a3a43"];
const [CONCRETE, GRAVEL, SOIL] = ["#93a3a5", "#8d8478", "#5a4030"];
const [GRASS, PAINT, WARNING] = ["#2f6e53", "#dfe8e4", "#ff8b78"];
export const BLOCK_WIDTH = 76;
export const [WIDE, BACK, FRONT, EDGE] = [BLOCK_WIDTH, -34, 30, 6];
/** The square of sidewalk that a ramp is cut into. */
const CUT = 30;
export const RAMP: Ramp = { axis: "y", middle: 0, edge: EDGE, inland: -1, run: 20, halfWidth: 9 };

const CAMERA = { fieldOfView: 24, lookAtY: -1, radius: 47 } as const;

/** Where the camera stands to see the block turned by these degrees, in a picture this wide. */
export function curbView(yaw: number, pitch: number, aspect: number) {
  const { fieldOfView, lookAtY, radius } = CAMERA;
  const [across, up] = [MathUtils.degToRad(-yaw), MathUtils.degToRad(-pitch)];
  const distance = radius / Math.sin(MathUtils.degToRad(fieldOfView / 2)) / Math.min(1, aspect);
  return {
    fieldOfView,
    from: [
      Math.sin(across) * Math.cos(up) * distance,
      lookAtY + Math.sin(up) * distance,
      Math.cos(across) * Math.cos(up) * distance,
    ],
    at: [0, lookAtY, 0],
  } as const;
}

/** A slab between two x and two z, `high` above `low`. */
const layer = (
  [left, right]: readonly [number, number],
  [back, front]: readonly [number, number],
  [low, high]: readonly [number, number],
  color: string,
  finish: Part["finish"] = "matte",
): Part =>
  box([right - left, high, front - back], [(left + right) / 2, low, (back + front) / 2], color, {
    finish,
  });

/** One piece of sidewalk, and one of the curb along it. */
export const walkway = (
  x: readonly [number, number],
  z: readonly [number, number],
): readonly Part[] => [
  layer(x, z, [-6.6, 5.4], CONCRETE),
  layer(x, z, [-1.2, 1.2], PAVING, "paving"),
];
export const curbstone = (x: readonly [number, number]): Part =>
  layer(x, [EDGE - 2.6, EDGE + 0.4], [-6.6, 6.7], CURBSTONE);

export function ground(look: CurbLook, level: Severity, isThin: boolean): readonly Part[] {
  const drop = CURB * (look === "missing_curb_ramp" ? at(LEVELS.drop, level) : 1);
  const [left, right] = [-WIDE / 2, WIDE / 2];
  const all = [left, right] as const;
  const end = look === "no_sidewalk" ? at(LEVELS.end, level) : right;
  const paved: readonly (readonly [readonly [number, number], readonly [number, number]])[] =
    look === "fixed_ramp"
      ? [
          [all, [BACK, EDGE - CUT]],
          [
            [left, -CUT / 2],
            [EDGE - CUT, EDGE],
          ],
          [
            [CUT / 2, right],
            [EDGE - CUT, EDGE],
          ],
        ]
      : [
          [
            [left, end],
            [BACK, EDGE],
          ],
        ];
  const curb: readonly (readonly [number, number])[] =
    look === "fixed_ramp"
      ? [
          [left, -CUT / 2],
          [CUT / 2, right],
        ]
      : [[left, end]];
  const isCrossing = look === "missing_curb_ramp" || look === "fixed_ramp";
  return [
    ...(isThin
      ? []
      : [
          layer(all, [BACK, FRONT], [-17, 7], SOIL),
          layer(all, [BACK, FRONT], [-10, 3.4], GRAVEL, "stone"),
        ]),
    layer(all, [EDGE, FRONT], [-6.6, 6.6 - drop], ASPHALT),
    ...paved.flatMap(([x, z]) => walkway(x, z)),
    ...curb.map(curbstone),
    ...(end < right ? [layer([end, right], [BACK, EDGE], [-6.6, 5.6], GRASS)] : []),
    ...(isCrossing
      ? [-24, -12, 0, 12, 24].map((x) =>
          layer([x - 3.4, x + 3.4], [EDGE + 3, FRONT - 1], [-drop, 0.25], PAINT),
        )
      : [-26, 0, 26].map((x) => layer([x - 7, x + 7], [20, 21.8], [-drop, 0.25], PAINT))),
  ];
}

/** The ramp's own square of sidewalk, which sinks into the curb. */
export const buildRampSquare = (finishes: Finishes): Corner =>
  buildCorner(
    { left: -CUT / 2, top: EDGE - CUT, size: CUT },
    [RAMP],
    finishes.paving,
    (_, z) => z > EDGE,
  );

function ramp(finishes: Finishes): readonly Object3D[] {
  const corner = buildRampSquare(finishes);
  corner.lower(1);
  return [corner.mesh, buildDomes(finishes, RAMP)];
}

export function place<T extends Object3D>(model: T, x: number, z: number, size = 1, turn = 0): T {
  model.position.set(x, 0, z);
  model.scale.setScalar(size);
  model.rotation.y = turn;
  return model;
}

/** Stalks where nobody has paved, from `end` on. */
const tufts = (end: number): readonly Part[] => {
  const wide = WIDE / 2 - end - 7;
  return Array.from({ length: Math.round(wide * 0.75) }, (_, index) => {
    const [x, z] = [end + 4 + ((index * 37) % 29) * (wide / 29), -30 + ((index * 53) % 33)];
    return [-0.5, 0, 0.5].map((lean) =>
      bar(
        [x, -1, z],
        [x + lean * 3, 3 + (index % 3), z + lean],
        0.7,
        index % 2 ? "#62b183" : "#4c9f78",
      ),
    );
  }).flat();
};

/** Something in the way: from a cone at the edge to the whole width closed. */
function blockage(finishes: Finishes, level: Severity): readonly Object3D[] {
  const cones = (...spots: readonly (readonly [number, number])[]) =>
    assemble(
      spots.flatMap(([x, z]) => cone(x, z)),
      finishes,
    );
  if (level === 1) return [cones([14, -24])];
  if (level === 2) return [cones([12, -25], [18, -17], [10, -15])];
  const board = (x: number, z: number, size: number, turn: number) => {
    const { group, lamps } = barricade(finishes, stripedBoard());
    lamps.forEach(({ material }) => (material.emissiveIntensity = 2.6));
    return place(group, x, z, size, turn);
  };
  const first = board(0, -13, 1.1, 0.9);
  if (level === 3) return [first, cones([-15, -3], [15, -22])];
  if (level === 4) return [board(-8, -14, 1.2, 1.2), board(14, -15, 1.2, 1.2), cones([-20, -2])];
  return [
    board(-16, -14, 1.45, 1.57),
    board(2, -14, 1.45, 1.57),
    board(20, -14, 1.45, 1.57),
    cones([-28, -4], [31, -4], [11, 1]),
  ];
}

export function onTop(look: CurbLook, finishes: Finishes, level: Severity): readonly Object3D[] {
  const warning = (size: readonly [number, number, number], z: number, x = 0) =>
    box(size, [x, 0.1, z], WARNING, { finish: "glow" });
  switch (look) {
    case "missing_curb_ramp":
      return [assemble([warning([34, 0.6, 2.6], EDGE - 1)], finishes)];
    case "fixed_ramp":
      return ramp(finishes);
    case "surface_problem": {
      const slab = buildSlab(finishes);
      slab.mend(0);
      slab.group.scale.y = at(LEVELS.heave, level);
      slab.group.position.set(0, 0, -13);
      return [slab.group];
    }
    case "obstruction":
      return blockage(finishes, level);
    case "fixed_walk": {
      const slab = buildSlab(finishes);
      slab.mend(1);
      return [place(slab.group, 0, -13)];
    }
    case "no_sidewalk": {
      const end = at(LEVELS.end, level);
      return [assemble([...tufts(end), warning([2.4, 0.6, 38], -14.5, end - 1)], finishes)];
    }
    case "steep_slope":
      return [
        assemble(
          [
            slice(
              [
                [-WIDE / 2 + 12, 0],
                [WIDE / 2, 0],
                [WIDE / 2, at(LEVELS.rise, level)],
              ],
              EDGE - 3 - BACK,
              [0, 0, BACK],
              CONCRETE,
              { finish: "paving" },
            ),
            warning([2.4, 0.6, 36], -15.5, -WIDE / 2 + 11),
          ],
          finishes,
        ),
      ];
  }
}

/** Where the crew leaves its cones, round what it has made. */
export const CONES = [
  [-17, 1],
  [17, 1],
  [-17, -26],
  [17, -26],
] as const;
/** The crew's truck, parked at the curb. */
export function buildParkedTruck(finishes: Finishes): Truck {
  const truck = buildTruck(finishes);
  truck.work(0);
  place(truck.group, -21, 19, TRUCK_SIZE).position.y = -CURB;
  return truck;
}

/** The crew: at the curb with the barrier still there, or gone, with cones round what they made. */
function crewAt(finishes: Finishes, crew: NonNullable<CurbOptions["crew"]>): readonly Object3D[] {
  if (crew === "leaving")
    return [
      assemble(
        CONES.flatMap(([x, z]) => cone(x, z)),
        finishes,
      ),
    ];
  return [buildParkedTruck(finishes).group];
}

export function buildCurb(
  finishes: Finishes,
  look: CurbLook,
  { level = USUAL_LEVEL, crew, isThin = false }: CurbOptions = {},
): readonly Group[] {
  const isTreeInWay = isThin || look === "steep_slope" || (look === "no_sidewalk" && level > 3);
  return [
    assemble(ground(look, level, isThin), finishes),
    ...(onTop(look, finishes, level) as readonly Group[]),
    ...(crew ? (crewAt(finishes, crew) as readonly Group[]) : []),
    ...(isTreeInWay ? [] : [place(buildTree(finishes, 3, 1).group, -28, -25, 0.5)]),
  ];
}
