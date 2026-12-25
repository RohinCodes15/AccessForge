import { MathUtils, type Group, type Object3D } from "three";
import { CURB, type Ramp } from "@/components/home/story-path";
import type { BarrierType } from "@/lib/barriers";
import { buildTree } from "./street-greenery";
import { buildCorner } from "./street-ground";
import { assemble, bar, box, slice, type Finishes, type Part } from "./street-kit";
import { barricade, buildDomes, buildSlab, cone, stripedBoard } from "./street-repairs";

// A block cut out of the street, with one barrier on it or the repair that takes its place. The
// barrier details turn it round, and scripts/pictures takes the still pictures of it.

export type CurbLook = BarrierType | "fixed_ramp" | "fixed_walk";

const [PAVING, CURBSTONE, ASPHALT] = ["#6f8589", "#a3b3b3", "#2a3a43"];
const [CONCRETE, GRAVEL, SOIL] = ["#93a3a5", "#8d8478", "#5a4030"];
const [GRASS, PAINT, WARNING] = ["#2f6e53", "#dfe8e4", "#ff8b78"];
const [WIDE, BACK, FRONT, EDGE] = [76, -34, 30, 6];
/** The square of sidewalk that a ramp is cut into. */
const CUT = 30;
const RAMP: Ramp = { axis: "y", middle: 0, edge: EDGE, inland: -1, run: 20, halfWidth: 9 };
const SLOPE_RISE = 20;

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

function ground(look: CurbLook): readonly Part[] {
  const [left, right] = [-WIDE / 2, WIDE / 2];
  const all = [left, right] as const;
  const end = look === "no_sidewalk" ? 2 : right;
  const walkway: readonly (readonly [readonly [number, number], readonly [number, number]])[] =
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
    layer(all, [BACK, FRONT], [-17, 7], SOIL),
    layer(all, [BACK, FRONT], [-10, 3.4], GRAVEL, "stone"),
    layer(all, [EDGE, FRONT], [-6.6, 6.6 - CURB], ASPHALT),
    ...walkway.flatMap(([x, z]) => [
      layer(x, z, [-6.6, 5.4], CONCRETE),
      layer(x, z, [-1.2, 1.2], PAVING, "paving"),
    ]),
    ...curb.map((x) => layer(x, [EDGE - 2.6, EDGE + 0.4], [-6.6, 6.7], CURBSTONE)),
    ...(end < right ? [layer([end, right], [BACK, EDGE], [-6.6, 5.6], GRASS)] : []),
    ...(isCrossing
      ? [-24, -12, 0, 12, 24].map((x) =>
          layer([x - 3.4, x + 3.4], [EDGE + 3, FRONT - 1], [-CURB, 0.25], PAINT),
        )
      : [-26, 0, 26].map((x) => layer([x - 7, x + 7], [20, 21.8], [-CURB, 0.25], PAINT))),
  ];
}

/** The ramp's own square of sidewalk, sunk into the curb, with its raised domes. */
function ramp(finishes: Finishes): readonly Object3D[] {
  const corner = buildCorner(
    { left: -CUT / 2, top: EDGE - CUT, size: CUT },
    [RAMP],
    finishes.paving,
    (_, z) => z > EDGE,
  );
  corner.lower(1);
  return [corner.mesh, buildDomes(finishes, RAMP)];
}

function place<T extends Object3D>(model: T, x: number, z: number, size = 1, turn = 0): T {
  model.position.set(x, 0, z);
  model.scale.setScalar(size);
  model.rotation.y = turn;
  return model;
}

/** Stalks where nobody has paved. */
const tufts: readonly Part[] = Array.from({ length: 22 }, (_, index) => {
  const [x, z] = [6 + ((index * 37) % 29), -30 + ((index * 53) % 33)];
  return [-0.5, 0, 0.5].map((lean) =>
    bar(
      [x, -1, z],
      [x + lean * 3, 3 + (index % 3), z + lean],
      0.7,
      index % 2 ? "#62b183" : "#4c9f78",
    ),
  );
}).flat();

function onTop(look: CurbLook, finishes: Finishes): readonly Object3D[] {
  const cones = (...at: readonly (readonly [number, number])[]) =>
    assemble(
      at.flatMap(([x, z]) => cone(x, z)),
      finishes,
    );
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
      return [place(slab.group, 0, -13), cones([-20, -4], [20, -20])];
    }
    case "obstruction": {
      const { group, lamps } = barricade(finishes, stripedBoard());
      lamps.forEach(({ material }) => (material.emissiveIntensity = 2.6));
      return [place(group, 0, -13, 1.1, 0.9), cones([-15, -3], [15, -22])];
    }
    case "fixed_walk": {
      const slab = buildSlab(finishes);
      slab.mend(1);
      return [place(slab.group, 0, -13)];
    }
    case "no_sidewalk":
      return [assemble([...tufts, warning([2.4, 0.6, 38], -14.5, 1)], finishes)];
    case "steep_slope":
      return [
        assemble(
          [
            slice(
              [
                [-WIDE / 2 + 12, 0],
                [WIDE / 2, 0],
                [WIDE / 2, SLOPE_RISE],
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

export function buildCurb(finishes: Finishes, look: CurbLook): readonly Group[] {
  const tree = buildTree(finishes, 3, 1).group;
  return [
    assemble(ground(look), finishes),
    ...(onTop(look, finishes) as readonly Group[]),
    // Out of the way of everything that is shown here.
    ...(look === "steep_slope" ? [] : [place(tree, -28, -25, 0.5)]),
  ];
}
