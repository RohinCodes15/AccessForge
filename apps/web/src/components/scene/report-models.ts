import { Group, MathUtils, type Object3D } from "three";
import { snap } from "@/components/home/block-story";
import { CURB } from "@/components/home/story-path";
import type { BarrierType } from "@/lib/barriers";
import { together } from "./block-models";
import {
  at,
  BACK,
  buildRampSquare,
  curbstone,
  EDGE,
  ground,
  LEVELS,
  onTop,
  place,
  RAMP,
  USUAL_LEVEL,
  walkway,
  WIDE,
} from "./curb-models";
import { during } from "./step-models";
import { buildTree } from "./street-greenery";
import { assemble, type Finishes } from "./street-kit";
import { buildDomes, buildSlab } from "./street-repairs";

// The block of street on "Track a report": the same one as in the still pictures, in pieces, so
// that its barrier can give way to the repair in front of the reader.

/** How far off the edge the last slab of a new sidewalk stands, or two sides would lie in one plane. */
const PROUD = 0.1;
const NEW_SLABS = 3;
/** The way past the place runs along the middle of the sidewalk, or up the ramp. */
const WALK_Z = -13;

type Spot = readonly [x: number, y: number, z: number];
type Way = {
  readonly from: readonly [x: number, z: number];
  readonly to: readonly [x: number, z: number];
  /** Where the reporter's pin stands. */
  readonly pin: Spot;
};
const along = (from: number, to: number) => ({ from: [from, WALK_Z], to: [to, WALK_Z] }) as const;
const WAYS: Readonly<Record<BarrierType, Way>> = {
  missing_curb_ramp: { from: [0, 21], to: [0, -20], pin: [0, 0, 1] },
  surface_problem: { ...along(-27, 27), pin: [0, 4, WALK_Z] },
  obstruction: { ...along(-28, 27), pin: [14, 0, -4] },
  no_sidewalk: { ...along(-18, 27), pin: [18, -1, WALK_Z] },
  steep_slope: { ...along(-32, 27), pin: [4, 7, WALK_Z] },
};

/** Shows a model from 0 to 1 of its size, or not at all. */
export function grow(model: Object3D, share: number, size = 1): void {
  model.visible = share > 0;
  model.scale.setScalar(Math.max(0.001, size * share));
}
/** Sinks into the ground it stands on. */
function sink(model: Object3D, share: number): void {
  model.visible = share < 1;
  model.scale.y = Math.max(0.001, 1 - share);
}

type Mend = (share: number) => void;
type Pieces = { readonly parts: readonly Object3D[]; readonly mend: Mend };

function rampPieces(finishes: Finishes): Pieces {
  const square = buildRampSquare(finishes);
  // Only its shape and colour are sent again later, so its texture has to be laid by now.
  square.lower(0);
  const [warning] = onTop("missing_curb_ramp", finishes, USUAL_LEVEL);
  const domes = buildDomes(finishes, RAMP);
  return {
    parts: [square.mesh, warning!, domes],
    mend(share) {
      sink(warning!, during(share, 0, 0.2));
      square.lower(MathUtils.smootherstep(share, 0.12, 0.75));
      grow(domes, snap(during(share, 0.7, 1)));
    },
  };
}

function slabPieces(finishes: Finishes): Pieces {
  const slab = buildSlab(finishes);
  place(slab.group, 0, WALK_Z);
  return { parts: [slab.group], mend: slab.mend };
}

/** Everything in the way is carried off, one thing after the other. */
function clearedPieces(finishes: Finishes): Pieces {
  const parts = onTop("obstruction", finishes, USUAL_LEVEL);
  const sizes = parts.map(({ scale }) => scale.x);
  return {
    parts,
    mend: (share) =>
      parts.forEach((part, index) => {
        const gone = during(share, index * 0.3, 0.7 + index * 0.3);
        part.position.y = gone ** 2 * 30;
        part.visible = gone < 1;
        part.scale.setScalar(Math.max(0.001, sizes[index]! * (1 - gone ** 3)));
      }),
  };
}

/** The missing stretch of sidewalk, laid slab by slab over the grass. */
function pavedPieces(finishes: Finishes): Pieces {
  const [grass] = onTop("no_sidewalk", finishes, USUAL_LEVEL);
  const start = at(LEVELS.end, USUAL_LEVEL);
  const wide = (WIDE / 2 - start) / NEW_SLABS;
  const slabs = Array.from({ length: NEW_SLABS }, (_, index) => {
    const x = start + index * wide;
    const to = x + wide + (index === NEW_SLABS - 1 ? PROUD : 0);
    return assemble([...walkway([x, to], [BACK - PROUD, EDGE]), curbstone([x, to])], finishes);
  });
  return {
    parts: [grass!, ...slabs],
    mend(share) {
      sink(grass!, during(share, 0, 0.35));
      slabs.forEach((slab, index) => {
        const laid = during(share, 0.2 + index * 0.2, 0.6 + index * 0.2);
        slab.visible = laid > 0;
        slab.position.y = (1 - laid) ** 2 * 34;
      });
    },
  };
}

/** The slope is dug away until the walk is level. */
function levelPieces(finishes: Finishes): Pieces {
  const [slope] = onTop("steep_slope", finishes, USUAL_LEVEL);
  return {
    parts: [slope!],
    mend: (share) => sink(slope!, MathUtils.smootherstep(share, 0, 1)),
  };
}

const PIECES: Readonly<Record<BarrierType, (finishes: Finishes) => Pieces>> = {
  missing_curb_ramp: rampPieces,
  surface_problem: slabPieces,
  obstruction: clearedPieces,
  no_sidewalk: pavedPieces,
  steep_slope: levelPieces,
};

export type Place = {
  readonly group: Group;
  readonly way: Way;
  /** From 0, with the barrier, to 1, with its repair. */
  readonly mend: Mend;
  /** How high the ground is where the lamp stands. */
  readonly heightAtLamp: (mended: number, x: number) => number;
};

export function buildPlace(finishes: Finishes, type: BarrierType): Place {
  const { parts, mend } = PIECES[type](finishes);
  // A ramp's square of sidewalk is level until it is lowered, so its ground serves for both.
  const base = type === "missing_curb_ramp" ? "fixed_ramp" : type;
  const hasTree = type !== "steep_slope";
  const rise = at(LEVELS.rise, USUAL_LEVEL) / (WIDE - 12);
  return {
    group: together(
      assemble(ground(base, USUAL_LEVEL, false), finishes),
      ...parts,
      ...(hasTree ? [place(buildTree(finishes, 3, 1).group, -28, -25, 0.5)] : []),
    ),
    way: WAYS[type],
    mend,
    heightAtLamp: (mended, x) =>
      type === "steep_slope"
        ? (x + WIDE / 2 - 12) * rise * (1 - MathUtils.smootherstep(mended, 0, 1))
        : 0,
  };
}

/** How high the mended way is at one place: all of it is level but a ramp. */
export const heightOf = (type: BarrierType, z: number) =>
  type === "missing_curb_ramp" ? -CURB * MathUtils.clamp((z - EDGE) / RAMP.run + 1, 0, 1) : 0;
