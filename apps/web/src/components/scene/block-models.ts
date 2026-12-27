import {
  AdditiveBlending,
  Group,
  MathUtils,
  Mesh,
  OrthographicCamera,
  Vector3,
  type CanvasTexture,
  type Object3D,
} from "three";
import { project } from "@/components/home/iso";
import {
  FRAME,
  MARKER_HEIGHT,
  TILE,
  TRIP_SPOTS,
  type Spot,
} from "@/components/planner/intersection";
import { atX, atZ, blockGround, CURB, K, LAWNS, type Rect } from "./block-ground";
import { buildClinic, type Clinic } from "./side-models";
import { buildFountain, buildLamp, buildTree, type Fountain, type Tree } from "./street-greenery";
import { buildHomes, buildHouse, type Homes } from "./street-homes";
import {
  assemble,
  ball,
  bar,
  box,
  lump,
  post,
  type At,
  type Finishes,
  type Part,
} from "./street-kit";
import { buildCar } from "./street-movers";

// The planner's intersection as a model: a block of street with apartments, a clinic, a house and
// a small park. It is live beside the budget, and scripts/pictures/intersection.ts photographs it.

export type Set = { readonly finishes: Finishes; readonly spot: CanvasTexture };

/** How dark it is, from 0 to 1. */
export const BLOCK_NIGHT = 0.4;
/** Half the width of what casts shadows, so that they are crisp. */
export const SHADOW_REACH = 190;

const HOME: Rect = [8, 6, 124, 66];
const HOME_HEIGHT = 56;
const CLINIC = { x: 386, y: 52, size: 0.72 } as const;
const HOUSE = { x: 58, y: 380, size: 0.74 } as const;
const PARK = { x: 380, y: 378, size: 0.62 } as const;
const TREES = [
  [26, 216, 0.5, 3],
  [80, 216, 0.58, 5],
  [364, 216, 0.55, 2],
  [416, 216, 0.6, 6],
  [344, 340, 0.56, 5],
  [418, 340, 0.62, 3],
  [344, 418, 0.6, 2],
  [16, 90, 0.44, 7],
] as const;
export const LAMPS = [
  [104, 108, 0],
  [326, 108, 0],
  [118, 432, 0.4],
] as const;
export const MAILBOX = [110, 80] as const;
export const BENCHES = [
  [56, 100],
  [302, 344],
] as const;
const FLOWERS = ["#ff8b78", "#ffb93b", "#f4ead6", "#c99ad0"] as const;

/** Moves, turns and sizes a model, and hands it back. */
export function put<T extends Object3D>(
  model: T,
  [x, y, z]: readonly [number, number, number],
  { turn = 0, size = 1 }: { readonly turn?: number; readonly size?: number } = {},
): T {
  model.position.set(x, y, z);
  model.rotation.y = turn;
  model.scale.setScalar(size);
  return model;
}
export const together = (...parts: readonly Object3D[]): Group => {
  const group = new Group();
  parts.forEach((part) => group.add(part));
  return group;
};

/** Low planting along a lawn: a clipped hedge with flowers in front of it. */
function bed(left: number, right: number, y: number): readonly Part[] {
  const count = Math.round((right - left) / 9);
  return Array.from({ length: count }, (_, index) => {
    const x = atX(left + ((index + 0.5) * (right - left)) / count);
    return [
      lump(2.3, [x, 1.6, atZ(y)], index % 2 ? "#4c9f78" : "#37836a", index + left),
      ball(0.8, [x + 1.2, 2.4, atZ(y) + 2.6], FLOWERS[index % FLOWERS.length]!),
      ball(0.65, [x - 1.4, 1.9, atZ(y) + 2.8], FLOWERS[(index + 2) % FLOWERS.length]!),
    ];
  }).flat();
}

function bench(x: number, y: number): readonly Part[] {
  const [cx, cz] = [atX(x), atZ(y)];
  return [
    box([12, 0.8, 3.4], [cx, 2.6, cz], "#a56f45", { bevel: 0.25 }),
    box([12, 3, 0.7], [cx, 4, cz - 1.7], "#a56f45", { bevel: 0.25 }),
    ...[-4.6, 4.6].map((dx) => box([0.8, 2.8, 3], [cx + dx, 0, cz], "#2c444c")),
  ];
}

/** Bulbs on a wire that sags between two poles. */
function festoon(from: At, to: At): readonly Part[] {
  const count = 9;
  const at = (index: number): At => {
    const share = index / count;
    const mix = (axis: 0 | 1 | 2) => from[axis] + (to[axis] - from[axis]) * share;
    return [mix(0), mix(1) - 14 * share * (1 - share), mix(2)];
  };
  return Array.from({ length: count }, (_, index) => {
    const [a, b] = [at(index), at(index + 1)];
    return [
      bar(a, b, 0.22, "#2c444c"),
      ...(index ? [ball(0.72, [a[0], a[1] - 0.7, a[2]], "#ffd58a", { finish: "glow" })] : []),
    ];
  }).flat();
}

/** Strings of light over the fountain, from three poles round the park. The side toward the reader is open. */
function parkLights(): readonly Part[] {
  const poles = [
    [424, 334],
    [336, 334],
    [336, 422],
  ].map(([x, y]): At => [atX(x!), 25, atZ(y!)]);
  const [right, back, left] = poles as [At, At, At];
  return [
    ...poles.flatMap(([x, high, z]) => [
      post([0.45, 0.6, high], [x, 0, z], "#2c444c", { sides: 10 }),
      ball(0.8, [x, high, z], "#2c444c"),
    ]),
    ...festoon(right, back),
    ...festoon(back, left),
    ...festoon(left, right),
  ];
}

/** What people leave on a sidewalk: a hydrant, a mailbox, benches, a bin, and the planting. */
function furniture(): readonly Part[] {
  const hydrant = [atX(286) + 3, atZ(428)] as const;
  const mailbox = [atX(MAILBOX[0]), atZ(MAILBOX[1])] as const;
  const paving = "#93a3a5";
  return [
    post([1.5, 1.7, 4.6], [hydrant[0], 0, hydrant[1]], "#e2654f", { sides: 14 }),
    ball(1.5, [hydrant[0], 4.8, hydrant[1]], "#e2654f"),
    bar([hydrant[0] - 2.4, 3, hydrant[1]], [hydrant[0] + 2.4, 3, hydrant[1]], 1.2, "#ffd58a"),
    box([3.6, 5, 3.2], [mailbox[0], 1.6, mailbox[1]], "#5d8fd1", { bevel: 1.2 }),
    box([2.6, 1.8, 2.2], [mailbox[0], 0, mailbox[1]], "#31454d"),
    ...BENCHES.flatMap(([x, y]) => bench(x, y)),
    ...bed(14, 98, 232),
    ...bed(350, 428, 232),
    // The path round the fountain, and the way to it.
    post([17, 17, 0.4], [atX(PARK.x), 0.5, atZ(PARK.y)], paving, { sides: 40, finish: "paving" }),
    box([28, 0.4, 7], [atX(330), 0.5, atZ(PARK.y)], paving, { finish: "paving" }),
    ...bed(362, 424, 424),
    ...parkLights(),
  ];
}

export type Block = {
  readonly group: Group;
  readonly homes: Homes;
  readonly house: Group;
  readonly clinic: Clinic & { readonly stand: Group };
  readonly fountain: Fountain;
  readonly trees: readonly Tree[];
};

/** Whether someone is in behind this window. */
export const isWindowLit = (pane: number) => (pane * 5 + 3) % 11 < 6;

export function buildBlock({ finishes, spot }: Set): Block {
  const [left, top, right, bottom] = HOME;
  const homes = buildHomes(finishes, [
    {
      x: atX(left),
      y: atZ(top),
      width: (right - left) * K,
      depth: (bottom - top) * K,
      height: HOME_HEIGHT,
      style: 2,
      roof: 2,
    },
  ]);
  homes.light((_, pane) => (isWindowLit(pane) ? 0.9 : 0), []);
  const model = buildClinic(finishes, "Clinic");
  model.play(0.35, 0, 0);
  // The clinic is modelled where another street has it, so its middle is moved to its own.
  model.group.position.set(-303, 0, 46);
  const clinic = { ...model, stand: together(model.group) };
  put(clinic.stand, [atX(CLINIC.x), 0, atZ(CLINIC.y)], { size: CLINIC.size });
  const house = together(put(buildHouse(finishes), [-9, 0, 0]));
  put(house, [atX(HOUSE.x), 0, atZ(HOUSE.y)], { size: HOUSE.size });
  const fountain = buildFountain(finishes);
  put(fountain.group, [atX(PARK.x), 0.5, atZ(PARK.y)], { size: PARK.size });
  fountain.flow(1.3, 9);
  const lamps = LAMPS.map(([x, y, turn]) => {
    const lamp = buildLamp(finishes, spot);
    lamp.shine(0.85);
    lamp.group.children.forEach((part) => {
      // Its pool of light must end on the sidewalk.
      const isPool =
        part instanceof Mesh &&
        (part.material as { blending?: number }).blending === AdditiveBlending;
      if (isPool) part.scale.setScalar(0.4);
    });
    return put(lamp.group, [atX(x), 0, atZ(y)], { turn, size: 0.72 });
  });
  const trees = TREES.map(([x, y, size, look]) => {
    // Its size is set here, so the tree itself is built at its full one.
    const tree = buildTree(finishes, look, 1);
    const isOnLawn = LAWNS.some(([l, t, r, b]) => x > l && x < r && y > t && y < b);
    put(tree.group, [atX(x), isOnLawn ? 0.5 : 0, atZ(y)], { size });
    return tree;
  });
  const taxi = put(buildCar(finishes, 1, spot).group, [atX(257), -CURB, atZ(338)], {
    turn: Math.PI,
    size: 0.8,
  });
  return {
    group: together(
      assemble([...blockGround(), ...furniture()], finishes),
      ...homes.groups,
      clinic.stand,
      house,
      fountain.group,
      taxi,
      ...lamps,
      ...trees.map(({ group }) => group),
    ),
    homes,
    house,
    clinic,
    fountain,
    trees,
  };
}

const [ACROSS, DOWN] = project(1000, 0);
const ELEVATION = Math.asin(DOWN / ACROSS);
/** The size of one unit of the drawing, in the model. */
const UNIT = (K * Math.SQRT1_2 * 1000) / ACROSS;
/** How high over its curb a repair's marker stands, in the model. */
export const MARKER_AT = (MARKER_HEIGHT * UNIT) / Math.cos(ELEVATION);
const AWAY = 900;

export type BlockCamera = {
  readonly camera: OrthographicCamera;
  /** Turns the block by so many radians and moves in on a place by a share from 0 to 1. */
  readonly aim: (turn: number, tilt: number, on: Vector3, share: number) => void;
};

/**
 * Looks at the block just as `project` draws it, so that until it is turned, the pictures and the
 * planner's markers fit the live model exactly.
 */
export function blockCamera(): BlockCamera {
  const [halfWidth, halfHeight] = [(FRAME.width / 2) * UNIT, (FRAME.height / 2) * UNIT];
  const camera = new OrthographicCamera(-halfWidth, halfWidth, halfHeight, -halfHeight, 1, 3000);
  const middle = ((FRAME.top + FRAME.height / 2) * 1000) / DOWN / 2;
  const nearer = atX(middle) * Math.SQRT2;
  const looked = new Vector3();
  const aim: BlockCamera["aim"] = (turn, tilt, on, share) => {
    const [angle, elevation] = [Math.PI / 4 + turn, ELEVATION + tilt];
    looked
      .set(Math.sin(angle) * nearer, 0, Math.cos(angle) * nearer)
      .lerp(on, share * CLOSE_UP.move);
    const flat = AWAY * Math.cos(elevation);
    camera.position.set(
      looked.x + Math.sin(angle) * flat,
      looked.y + AWAY * Math.sin(elevation),
      looked.z + Math.cos(angle) * flat,
    );
    camera.lookAt(looked);
    camera.zoom = MathUtils.lerp(1, CLOSE_UP.zoom, share);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  };
  aim(0, 0, new Vector3(), 0);
  return { camera, aim };
}
/** How far the camera goes toward a place it moves in on, and how much larger it shows it. */
const CLOSE_UP = { move: 0.62, zoom: 1.55 } as const;

export const placeOf = ({ x, y }: Spot, height = 0) => new Vector3(atX(x), height, atZ(y));

/** The old ramp across the street from the first place on the trip. */
export const OLD_RAMP: Spot = { ...TRIP_SPOTS.curb, x: TILE.width - 172, toStreet: [-1, 0] };
