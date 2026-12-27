import {
  AdditiveBlending,
  Color,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  Vector3,
  type CanvasTexture,
} from "three";
import type { Occupant } from "@/components/pilot/report-windows";
import { PANE_SIZE, panes } from "@/components/home/iso";
import { CURB } from "@/components/home/story-path";
import { HOUSE, LOBBY_HEIGHT, NEIGHBOURS, ROAD, SIDEWALK } from "./house-plan";
import { buildLamp, buildTree } from "./street-greenery";
import { buildHomes, DARK_GLASS, LIT_GLASS, RIPPLE_GLASS } from "./street-homes";
import { assemble, ball, bar, box, lump, post, type Finishes, type Part } from "./street-kit";

// The apartment house of the pilot page and the street it stands on.

const [PAVING, CURBSTONE, ASPHALT, GRASS] = ["#7d9296", "#c3cfcd", "#223038", "#2f6e53"];
const [LIMESTONE, PANEL, TEAL, CREAM] = ["#d8c9ad", "#bfae90", "#2f7f78", "#ecd9b8"];
const [DOOR, WARM, IRON, WOOD] = ["#e2654f", "#ffd993", "#2c444c", "#a56f45"];
/** How far the street goes on to either side. */
const FAR = 760;
const DOORWAY = { wide: 20, tall: 19 } as const;

const ground: readonly Part[] = [
  box([FAR * 2, 4, 520], [0, -4.3, -260], GRASS),
  box([FAR * 2, CURB, SIDEWALK.to - 3], [0, -CURB, (SIDEWALK.to - 3) / 2], PAVING, {
    finish: "paving",
  }),
  box([FAR * 2, CURB + 0.3, 3], [0, -CURB, SIDEWALK.to - 1.5], CURBSTONE),
  box([FAR * 2, 2, ROAD.to - ROAD.from], [0, -CURB - 2, (ROAD.from + ROAD.to) / 2], ASPHALT),
  box([FAR * 2, CURB + 0.3, 200], [0, -CURB, ROAD.to + 100], PAVING, { finish: "paving" }),
  ...Array.from({ length: 30 }, (_, index) =>
    box([17, 0.3, 1.8], [-FAR + 200 + index * 36, -CURB, 96], "#dfe8e4"),
  ),
];

const planter = (x: number, wide: number, seed: number): readonly Part[] => [
  box([wide, 4.6, 7], [x, 0, 6.4], "#c9bda8", { finish: "stone", bevel: 0.5 }),
  ...Array.from({ length: Math.round(wide / 5) }, (_, index) => {
    const at = x - wide / 2 + 3 + index * 5;
    return [
      lump(3.6, [at, 6.4, 6.2], index % 2 ? "#4c9f78" : "#37836a", index + seed),
      ball(0.8, [at + 1.4, 9.4, 7.8], ["#ff8b78", "#ffb93b", "#f4ead6"][index % 3]!),
    ];
  }).flat(),
];

const bench = (x: number): readonly Part[] => [
  ...[0, 1.9, 3.8].map((dz) => box([20, 0.7, 1.5], [x, 5, 3.4 + dz], WOOD, { bevel: 0.2 })),
  ...[7.4, 9.7].map((y) => box([20, 1.7, 0.7], [x, y, 2.3], WOOD, { bevel: 0.2 })),
  ...[-7.6, 7.6].flatMap((dx) => [
    box([0.9, 5, 5.4], [x + dx, 0, 5], IRON),
    bar([x + dx, 5, 2.6], [x + dx, 11.4, 1.8], 0.8, IRON),
  ]),
];

/** The ground floor: no windows, because on this house a window is a report. */
function lobby(): readonly Part[] {
  const { x, width, depth } = HOUSE;
  const right = x + width;
  const bays = [-78, -47, 47, 78];
  return [
    box([width + 4, LOBBY_HEIGHT, depth + 2], [0, 0, -depth / 2 - 1], LIMESTONE, {
      finish: "stone",
    }),
    box([width + 7, 3, depth + 5], [0, 0, -depth / 2], PANEL, { finish: "stone", bevel: 0.4 }),
    box([width + 8, 2, depth + 6], [0, LOBBY_HEIGHT - 1.4, -depth / 2], CREAM, { bevel: 0.6 }),
    ...[-92, -62.5, -32, 32, 62.5, 92].map((at) =>
      box([5, LOBBY_HEIGHT - 4, 1.6], [at, 3, 0.4], CREAM, { bevel: 0.4 }),
    ),
    ...bays.map((at) => box([19, 13, 0.8], [at, 7, 0.1], PANEL, { finish: "stone", bevel: 0.3 })),
    ...[-20, -49, -78].map((z) => box([0.8, 13, 19], [right + 2.1, 7, z], PANEL, { bevel: 0.3 })),
  ];
}

/** The way in, level with the sidewalk. */
const entrance: readonly Part[] = [
  box([36, 29, 5], [0, 0, 0.6], TEAL, { bevel: 0.8 }),
  box([40, 2.4, 7], [0, 28, 1.4], CREAM, { bevel: 0.6 }),
  box([DOORWAY.wide + 3, DOORWAY.tall + 1.6, 0.8], [0, 0, 3], CREAM, { bevel: 0.2 }),
  box([DOORWAY.wide, DOORWAY.tall, 0.6], [0, 0.2, 3.3], WARM, { finish: "glow" }),
  // Coats and a plant in the hall, against the light.
  post([2.2, 1.6, 4], [-6.4, 0.2, 3.9], DOOR, { sides: 12 }),
  lump(3, [-6.4, 6.6, 3.9], "#37836a", 5),
  // The canopy, with its light underneath.
  box([46, 1.8, 17], [0, 23, 11], TEAL, { bevel: 0.6 }),
  box([44, 0.5, 15.6], [0, 22.6, 11], "#ffd58a", { finish: "glow" }),
  ...[-20.5, 20.5].map((x) => post([0.7, 0.7, 23], [x, 0, 18], "#c9d6d8", { finish: "metal" })),
  box([30, 0.3, 14], [0, 0.02, 12], "#35515a", { bevel: 0.1 }),
];

/** One leaf of the sliding door: a coral frame round clear glass. */
const leaf = (finishes: Finishes): Group => {
  const [wide, tall] = [DOORWAY.wide / 2, DOORWAY.tall];
  return assemble(
    [
      ...[0, tall - 1.4].map((y) => box([wide, 1.6, 0.7], [0, y + 0.2, 4.6], DOOR)),
      ...[-1, 1].map((side) =>
        box([1.4, tall, 0.7], [side * (wide / 2 - 0.7), 0.2, 4.6], DOOR, { bevel: 0.2 }),
      ),
      box([0.6, 5, 0.7], [0, 7, 5], CREAM),
    ],
    finishes,
  );
};

/** Short bars round a window, like the dashed outline of a pending report in the list. */
function dashes(finishes: Finishes): Mesh {
  const [x, y] = [PANE_SIZE.width / 2 - 0.6, PANE_SIZE.height / 2 - 0.6];
  const parts = [
    ...[-1, 1].flatMap((side) => [
      ...[-0.66, 0, 0.66].map((at) => box([1.3, 0.8, 0.5], [at * x, side * y - 0.4, 0.5], "#fff")),
      ...[-0.7, -0.23, 0.23, 0.7].map((at) =>
        box([0.8, 1.3, 0.5], [side * x, at * y - 0.65, 0.5], "#fff"),
      ),
    ]),
  ];
  return assemble(parts, finishes).children[0] as Mesh;
}

const LIT: Readonly<Record<Occupant["group"], Color>> = {
  verified: LIT_GLASS,
  // Its outline does the shining.
  pending: DARK_GLASS.clone().lerp(LIT_GLASS, 0.12),
  underway: new Color("#f3f7f4"),
  resolved: new Color("#5ce6a1"),
};
const OUTLINE = new Color("#ffc45e");
const RIPPLE = { reach: 130, wide: 22 } as const;

/** The house itself. `light` says how far each occupied window has come on, from 0 to 1. */
export function buildApartments(finishes: Finishes) {
  const homes = buildHomes(finishes, [HOUSE, ...NEIGHBOURS]);
  const [house, ...others] = homes.groups;
  const glass = homes.glass[0]!;
  house!.position.y = LOBBY_HEIGHT;
  const outline = new InstancedMesh(
    dashes(finishes).geometry,
    new MeshBasicMaterial({ color: OUTLINE, toneMapped: false }),
    glass.count,
  );
  outline.frustumCulled = false;
  house!.add(outline);
  const places = Array.from({ length: glass.count }, (_, index) => {
    const place = new Matrix4();
    glass.getMatrixAt(index, place);
    return place;
  });
  const lows = panes(HOUSE).map(({ low }) => low);
  const [color, size, matrix] = [new Color(), new Vector3(), new Matrix4()];
  return {
    house: house!,
    others,
    /** `ripple` runs from 0 to 1 as a cool wave climbs the house. */
    light(occupants: readonly Occupant[], shareOf: (order: number) => number, ripple: number) {
      const orders = new Map(occupants.map(({ window }, order) => [window, order]));
      places.forEach((place, index) => {
        const order = orders.get(index);
        const share = order === undefined ? 0 : shareOf(order);
        const group = order === undefined ? undefined : occupants[order]!.group;
        color.copy(DARK_GLASS);
        if (ripple > 0) {
          const distance = Math.abs(lows[index]! + 20 - ripple * RIPPLE.reach);
          color.lerp(RIPPLE_GLASS, Math.max(0, 1 - distance / RIPPLE.wide));
        }
        if (group) color.lerp(LIT[group], share);
        glass.setColorAt(index, color);
        matrix.copy(place).scale(size.setScalar(group === "pending" ? share : 0));
        outline.setMatrixAt(index, matrix);
      });
      glass.instanceColor!.needsUpdate = true;
      outline.instanceMatrix.needsUpdate = true;
    },
  };
}

function doorLight(spot: CanvasTexture): Mesh<PlaneGeometry, MeshBasicMaterial> {
  const pool = new Mesh(
    new PlaneGeometry(76, 46).rotateX(-Math.PI / 2),
    new MeshBasicMaterial({
      map: spot,
      color: "#ffc36b",
      transparent: true,
      blending: AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  pool.position.set(0, 0.9, 16);
  return pool;
}

/** Lower than the first windows, so that no lamp hides a report. */
const LAMP_SIZE = 0.7;
/** Where each lamp stands and which way its arm points. */
const LAMPS = [
  [-62, 36, Math.PI * 0.25],
  [86, 36, Math.PI * 0.75],
] as const;
const TREES = [
  [-112, 33, 1.05],
  [196, 30, 1.05],
  [214, -52, 1.25],
  [150, -150, 1.4],
  [262, -8, 1.2],
  [-196, 32, 0.95],
] as const;

export function buildStreetFront(finishes: Finishes) {
  return assemble(
    [...ground, ...planter(-32, 20, 1), ...planter(32, 20, 7), ...bench(-78)],
    finishes,
  );
}
export function buildHouseFront(finishes: Finishes, spot: CanvasTexture) {
  const front = assemble([...lobby(), ...entrance], finishes);
  const leaves = [-1, 1].map((side) => ({ side, group: leaf(finishes) }));
  const pool = doorLight(spot);
  return {
    parts: [front, pool, ...leaves.map(({ group }) => group)],
    /** Slides the doors apart. */
    open(share: number) {
      leaves.forEach(({ side, group }) => {
        group.position.x = side * (DOORWAY.wide / 4 + share * (DOORWAY.wide / 2 - 2));
      });
      pool.material.opacity = 0.35 + share * 0.3;
    },
  };
}
export const buildStreetLamps = (finishes: Finishes, spot: CanvasTexture) =>
  LAMPS.map(([x, z, turn]) => {
    const lamp = buildLamp(finishes, spot);
    lamp.group.position.set(x, 0, z);
    lamp.group.rotation.y = turn;
    lamp.group.scale.setScalar(LAMP_SIZE);
    return lamp;
  });
export const buildStreetTrees = (finishes: Finishes) =>
  TREES.map(([x, z, size], index) => {
    const { group } = buildTree(finishes, index + 5, size);
    group.position.set(x, 0, z);
    return group;
  });
