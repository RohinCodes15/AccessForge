import {
  Group,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  PointLight,
  type CanvasTexture,
  type Object3D,
} from "three";
import { CURB, type Ramp } from "@/components/home/story-path";
import type { LaneMark } from "@/components/routing/trip-lane";
import { CLINIC_AT, SIGN_AT, buildClinic } from "./side-models";
import { breathe } from "./stage";
import { buildCorner } from "./street-ground";
import { buildLamp, buildTree } from "./street-greenery";
import { buildHomes, type Block } from "./street-homes";
import {
  assemble,
  bar,
  box,
  drawnTexture,
  post,
  slice,
  type Finishes,
  type Part,
} from "./street-kit";
import { barricade, buildDomes, buildSlab, cone, stripedBoard } from "./street-repairs";
import {
  CROSSING,
  GAP_LENGTH,
  RAMP_RUN,
  SLOPE,
  rideLength,
  rideStops,
  type RideStop,
} from "./ride-plan";

// The street of a ride, seen by someone travelling it: a sidewalk that runs away from the camera,
// with each barrier of the trip across it, and the repair that takes its place. The way runs
// along -z from 0.

const [PAVING, CURBSTONE, ASPHALT] = ["#7d9296", "#c3cfcd", "#223038"];
const [GRASS, PAINT, WARNING, NEW] = ["#2f6e53", "#dfe8e4", "#ff8b78", "#d6dedb"];
const WALK = { left: -24, right: 20, middle: -2, wide: 44 } as const;
const BEHIND = 170;
const BEYOND = 150;
const CORNER = 44;
/** The lamp of a repair stands this far behind the barrier. */
const PAST_REPAIR = 44;

type Span = readonly [from: number, to: number];
type Station = {
  readonly parts: readonly Object3D[];
  /** 0 is as it is today, 1 is repaired. */
  readonly mend: (share: number) => void;
};
export type RideStreet = {
  readonly group: Group;
  readonly stops: readonly RideStop[];
  readonly length: number;
  readonly mend: (index: number, share: number) => void;
  /** Opens the doors at the end. */
  readonly open: (share: number) => void;
};

/** What is left of a stretch once these spans are cut out of it. */
function without(whole: Span, cuts: readonly Span[]): readonly Span[] {
  return cuts.reduce<readonly Span[]>(
    (spans, [from, to]) =>
      spans.flatMap(([a, b]): readonly Span[] =>
        to <= a || from >= b
          ? [[a, b]]
          : [...(from > a ? [[a, from] as const] : []), ...(to < b ? [[to, b] as const] : [])],
      ),
    [whole],
  );
}
/** A slab across x that runs along the way from one place to another. */
const strip = (
  [left, right]: Span,
  [from, to]: Span,
  [low, high]: Span,
  color: string,
  finish: Part["finish"] = "matte",
): Part =>
  box([right - left, high - low, to - from], [(left + right) / 2, low, -(from + to) / 2], color, {
    finish,
  });
const place = <T extends Object3D>(model: T, x: number, along: number, size = 1, turn = 0): T => {
  model.position.set(x, 0, -along);
  model.scale.setScalar(size);
  model.rotation.y = turn;
  return model;
};
const settle = (share: number) => 1 - (1 - share) ** 3;

function curbStation(finishes: Finishes, at: number): Station {
  const ramp = (edge: number, inland: Ramp["inland"]): Ramp => ({
    axis: "y",
    middle: WALK.middle,
    edge,
    inland,
    run: RAMP_RUN,
    halfWidth: 10,
  });
  const [near, far] = [ramp(-(at - CROSSING), 1), ramp(-at, -1)];
  const isStreet = (_: number, z: number) => z < near.edge && z > far.edge;
  const here = buildCorner(
    { left: WALK.left, top: near.edge, size: CORNER },
    [near],
    finishes.paving,
    isStreet,
  );
  here.lower(1);
  const there = buildCorner(
    { left: WALK.left, top: far.edge - CORNER, size: CORNER },
    [far],
    finishes.paving,
    isStreet,
  );
  there.lower(0);
  const domes = buildDomes(finishes, far);
  const glow = assemble(
    [box([WALK.wide, 0.6, 2.4], [WALK.middle, 0.05, -at - 1.2], WARNING, { finish: "glow" })],
    finishes,
  );
  let sunk = 0;
  return {
    parts: [here.mesh, buildDomes(finishes, near), there.mesh, domes, glow],
    mend(share) {
      const next = settle(Math.min(1, share / 0.7));
      if (next !== sunk) there.lower(next);
      sunk = next;
      glow.visible = share < 0.15;
      const laid = Math.max(0, (share - 0.7) / 0.3);
      domes.visible = laid > 0;
      domes.scale.setScalar(Math.max(0.001, settle(laid)));
    },
  };
}

function gapStation(finishes: Finishes, at: number): Station {
  const span: Span = [at, at + GAP_LENGTH];
  const tufts = Array.from({ length: 44 }, (_, index) => {
    const x = WALK.left + 2 + ((index * 37) % (WALK.wide - 4));
    const z = -at - 3 - ((index * 53) % (GAP_LENGTH - 6));
    const color = index % 2 ? "#62b183" : "#4c9f78";
    return [-0.5, 0, 0.5].map((lean) =>
      bar([x, 0, z], [x + lean * 3, 4 + (index % 3), z + lean], 0.7, color),
    );
  }).flat();
  const rough = assemble(
    [
      box([WALK.wide, 0.6, 2], [WALK.middle, 0, -at - 1], WARNING, { finish: "glow" }),
      ...Array.from({ length: 5 }, (_, index) =>
        post([9, 9, 0.4], [Math.sin(index * 0.8) * 7 - 3, 0, -at - 9 - index * 14], "#8a6a4a", {
          sides: 14,
        }),
      ),
      ...tufts,
    ],
    finishes,
  );
  const paved = assemble([strip([WALK.left, WALK.right], span, [-4, 0], NEW, "paving")], finishes);
  return {
    parts: [
      assemble([strip([WALK.left, WALK.right], span, [-4, -0.1], GRASS)], finishes),
      rough,
      paved,
    ],
    mend(share) {
      rough.scale.y = Math.max(0.001, 1 - share * 1.6);
      rough.visible = share < 0.62;
      paved.visible = share > 0.35;
      paved.position.y = (1 - settle(Math.max(0, (share - 0.35) / 0.65))) * 16;
    },
  };
}

function slopeStation(finishes: Finishes, at: number): Station {
  const { up, top, down, steep, gentle } = SLOPE;
  const outline = [
    [0, 0],
    [up, steep],
    [up + top, steep],
    [up + top + down, 0],
  ] as const;
  // The outline runs along x, and is turned to climb away from the traveler.
  const hill = assemble(
    [slice(outline, WALK.wide, [0, 0, 0], PAVING, { finish: "paving", turn: [0, Math.PI / 2, 0] })],
    finishes,
  );
  hill.position.set(WALK.left, 0.05, -at);
  const glow = assemble(
    [box([WALK.wide, 0.6, 2.4], [WALK.middle, 0.1, -at + 1.4], WARNING, { finish: "glow" })],
    finishes,
  );
  return {
    parts: [hill, glow],
    mend(share) {
      hill.scale.y = 1 + (gentle / steep - 1) * settle(share);
      glow.visible = share < 0.15;
    },
  };
}

function obstructionStation(finishes: Finishes, at: number): Station {
  const { group, lamps } = barricade(finishes, stripedBoard());
  lamps.forEach(({ material }) => (material.emissiveIntensity = 2.6));
  place(group, WALK.middle, at + 6, 1.35, 0.12);
  const cones = assemble([...cone(-17, -at + 7), ...cone(12, -at + 2)], finishes);
  return {
    parts: [group, cones],
    mend(share) {
      const gone = Math.min(1, share / 0.7);
      group.position.y = gone ** 2 * 60;
      group.scale.setScalar(1.35 * Math.max(0.001, 1 - gone ** 3));
      cones.visible = share < 0.4;
    },
  };
}

function surfaceStation(finishes: Finishes, at: number): Station {
  const slab = buildSlab(finishes);
  slab.mend(0);
  return { parts: [place(slab.group, WALK.middle, at + 18, 1.5, 0.08)], mend: slab.mend };
}

/** Recorded on this trip, and no reason for this traveler to stop. */
const asideStation = (finishes: Finishes, at: number): Station => ({
  parts: [assemble(cone(WALK.right - 5, -at), finishes)],
  mend: () => {},
});

const STATIONS: Readonly<Record<RideStop["look"], (finishes: Finishes, along: number) => Station>> =
  {
    curb: curbStation,
    surface: surfaceStation,
    obstruction: obstructionStation,
    gap: gapStation,
    slope: slopeStation,
    aside: asideStation,
  };

function ground(length: number, stops: readonly RideStop[]): readonly Part[] {
  const curbs = stops.filter(({ look }) => look === "curb");
  const roads = curbs.map(({ along }): Span => [along - CROSSING, along]);
  const corners = curbs.map(({ along }): Span => [along - CROSSING - CORNER, along + CORNER]);
  const gaps = stops
    .filter(({ look }) => look === "gap")
    .map(({ along }): Span => [along, along + GAP_LENGTH]);
  const whole: Span = [-BEHIND, length + BEYOND];
  return [
    strip([-700, 700], [-BEHIND, length + 400], [-6, -4.2], ASPHALT),
    ...without(whole, roads).flatMap((span) => [
      strip([-420, WALK.left], span, [-4.2, -0.1], GRASS),
      strip([98, 420], span, [-4.2, -0.1], GRASS),
      strip([94, 98], span, [-4.2, 0.2], CURBSTONE),
    ]),
    ...without(whole, [...corners, ...gaps]).map((span) =>
      strip([WALK.left, WALK.right], span, [-4, 0], PAVING, "paving"),
    ),
    ...without(whole, corners).map((span) =>
      strip([WALK.right, WALK.right + 3], span, [-4, 0.3], CURBSTONE),
    ),
    ...curbs.flatMap(({ along }) => [
      ...[-2, -1, 0, 1, 2].map((index) =>
        box(
          [7, 0.25, CROSSING - 8],
          [WALK.middle + index * 9, -CURB, -along + CROSSING / 2],
          PAINT,
        ),
      ),
      ...[-CROSSING - CORNER / 2, CORNER / 2].map((from) =>
        strip(
          [WALK.right, WALK.right + 3],
          [along + from - CORNER / 2, along + from + CORNER / 2],
          [-4, 0.3],
          CURBSTONE,
        ),
      ),
    ]),
    ...without([-BEHIND, length + 60], corners).flatMap(([from, to]) =>
      Array.from({ length: Math.floor((to - from) / 32) }, (_, index) =>
        box([1.6, 0.25, 15], [58, -CURB, -(from + 14 + index * 32)], PAINT),
      ),
    ),
  ];
}

const HOME = { wide: 92, deep: 84, apart: 100 } as const;
const HEIGHTS = [84, 118, 66, 100, 84, 134] as const;

/** Homes on both sides, wherever a whole one fits between two streets. */
function homes(length: number, roads: readonly Span[]): readonly Block[] {
  const side = (x: number, from: number, shift: number) =>
    without([from, length + 40], roads).flatMap(([a, b]) =>
      Array.from({ length: Math.max(0, Math.floor((b - a - 4) / HOME.apart)) }, (_, index) => {
        const along = a + 6 + index * HOME.apart;
        const look = Math.round(along / HOME.apart) + shift;
        return {
          x,
          y: -(along + HOME.deep),
          width: HOME.wide,
          depth: HOME.deep,
          height: HEIGHTS[((look % 6) + 6) % 6]!,
          style: (((look * 5) % 6) + 6) % 6,
        };
      }),
    );
  return [
    ...side(-146, -90, 2),
    ...side(116, -40, 5),
    // The city goes on behind the place at the end.
    { x: -190, y: -(length + 210), width: 110, depth: 60, height: 134, style: 4 },
    { x: 60, y: -(length + 190), width: 110, depth: 60, height: 118, style: 0 },
  ];
}

function streetLamp(finishes: Finishes, spot: CanvasTexture, ground?: number) {
  const lamp = buildLamp(finishes, spot, ground);
  // Dozens of real lights would be slow. Their pools on the ground say enough.
  lamp.group.children
    .filter((part) => part instanceof PointLight)
    .forEach((light) => light.removeFromParent());
  return lamp;
}

/** The letter of the destination, as on the map, on the sign over its door. */
function pin(length: number): Mesh {
  const letter = drawnTexture(128, 128, (pen) => {
    pen.fillStyle = "#04171f";
    pen.font = "800 92px 'Hubot Sans', 'Helvetica Neue', sans-serif";
    pen.textAlign = "center";
    pen.textBaseline = "middle";
    pen.fillText("B", 64, 70);
  });
  const sign = new Mesh(
    new PlaneGeometry(17, 17),
    new MeshBasicMaterial({ map: letter, transparent: true, toneMapped: false }),
  );
  sign.position.set(WALK.middle, SIGN_AT.y, SIGN_AT.z - length + 4);
  return sign;
}

export async function buildRideStreet(
  finishes: Finishes,
  spot: CanvasTexture,
  marks: readonly LaneMark[],
): Promise<RideStreet> {
  const stops = rideStops(marks);
  const length = rideLength(marks);
  const roads = stops
    .filter(({ look }) => look === "curb")
    .map(({ along }): Span => [along - CROSSING - 10, along + 10]);
  const group = new Group();
  group.add(assemble(ground(length, stops), finishes));
  await breathe();
  const buildings = buildHomes(finishes, homes(length, roads));
  buildings.light((building, pane) => ((building * 7 + pane * 5) % 11 < 5 ? 0.9 : 0), []);
  group.add(...buildings.groups);
  await breathe();
  const stations = stops.map(({ look, along }): Station => {
    const { parts, mend } = STATIONS[look](finishes, along);
    if (look === "aside") return { parts, mend };
    // Dark until the repair opens the way.
    // A hill that is left after its repair would hide light that falls on flat ground.
    const lamp = streetLamp(finishes, spot, look === "slope" ? SLOPE.gentle + 1 : undefined);
    return {
      parts: [...parts, place(lamp.group, WALK.left - 3, along + PAST_REPAIR)],
      mend(share) {
        mend(share);
        lamp.shine(share);
      },
    };
  });
  stations.forEach(({ parts, mend }) => {
    mend(0);
    group.add(...parts);
  });
  const free = (along: number) =>
    stops.every(({ along: at, look }) => look === "aside" || along < at - 74 || along > at + 40);
  Array.from({ length: Math.ceil(length / 95) }, (_, index) => 40 + index * 95)
    .filter(free)
    .forEach((along, index) => {
      const lamp = streetLamp(finishes, spot);
      lamp.shine(0.75);
      const tree = buildTree(finishes, index + 3, 0.9).group;
      group.add(
        place(lamp.group, WALK.left - 3, along),
        place(tree, index % 2 ? 108 : -39, along + 40, 0.9),
      );
    });
  await breathe();
  const door = buildClinic(finishes, null);
  door.group.position.set(WALK.middle - CLINIC_AT, 0, -length + 4);
  door.play(1, 0, 0);
  group.add(door.group, pin(length));
  return {
    group,
    stops,
    length,
    mend: (index, share) => stations[index]!.mend(share),
    open: (share) => door.play(1, share, 0),
  };
}
