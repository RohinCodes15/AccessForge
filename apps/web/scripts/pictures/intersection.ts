import { AdditiveBlending, Group, Mesh, OrthographicCamera, type Object3D } from "three";
import { project } from "@/components/home/iso";
import type { Ramp } from "@/components/home/story-path";
import {
  BLOCKS,
  CELL,
  FRAME,
  LOOKS,
  markerFoot,
  SPOTS,
  TILE,
  type Look,
  type Spot,
} from "@/components/planner/intersection";
import { createStage, softSpot } from "@/components/scene/stage";
import { buildCorner } from "@/components/scene/street-ground";
import { buildLamp, buildTree } from "@/components/scene/street-greenery";
import { buildHomes, type Block } from "@/components/scene/street-homes";
import { assemble, box, createFinishes, type Part } from "@/components/scene/street-kit";
import { buildCar } from "@/components/scene/street-movers";
import {
  barricade,
  buildDomes,
  buildSlab,
  cone,
  stripedBoard,
} from "@/components/scene/street-repairs";
import { put, together, type Set } from "./studio";

// The planner's intersection, as two pictures: the street as it is, and a sheet with what each
// repair changes in it. A cell of the sheet holds only the pixels that differ from the street, so
// laid over it they look as if they had been photographed together, shadows and all.

/** The planner measures its street in the units of its drawing. The models are this much smaller. */
const K = 4 / 7;
const CURB = 4;
const [PAVING, CURBSTONE, ASPHALT] = ["#6f8589", "#a3b3b3", "#2a3a43"];
const [GRASS, PAINT] = ["#2f6e53", "#dfe8e4"];
const NIGHT = 0.36;
/** Pixels for each unit of the drawing, for sharp screens. */
const SCALE = 2;
const atX = (x: number) => (x - TILE.width / 2) * K;
const atZ = (y: number) => (y - TILE.depth / 2) * K;

type Rect = readonly [left: number, top: number, right: number, bottom: number];
/** The squares of sidewalk that ramps are cut into; both sides of a median share one. */
const patchOf = ({ x, y, toStreet: [dx] }: Spot): Rect => {
  if (y === 184 || y === 248) return x < 220 ? [116, 184, 180, 248] : [268, 184, 332, 248];
  if (dx) return dx > 0 ? [132, y - 24, 180, y + 24] : [268, y - 24, 316, y + 24];
  const top = y === 120 ? 72 : 312;
  return [x - 24, top, x + 24, top + 48];
};
const SIDEWALKS: readonly Rect[] = [
  [0, 0, 132, 120],
  [132, 0, 180, 20],
  [132, 68, 180, 72],
  [316, 0, 440, 120],
  [268, 0, 316, 20],
  [268, 68, 316, 72],
  [0, 184, 116, 248],
  [332, 184, 440, 248],
  [0, 312, 132, 440],
  [132, 360, 180, 364],
  [132, 412, 180, 440],
  [316, 312, 440, 440],
  [268, 360, 316, 364],
  [268, 412, 316, 440],
];
const HOMES: readonly (readonly [Rect, height: number, style: number])[] = [
  [[8, 6, 124, 66], 50, 2],
  [[330, 6, 434, 66], 34, 3],
  [[8, 352, 92, 434], 34, 4],
];
const TREES = [
  [24, 216, 0.52, 3],
  [74, 216, 0.6, 5],
  [368, 216, 0.55, 2],
  [416, 216, 0.6, 6],
  [380, 354, 0.62, 5],
  [416, 408, 0.7, 3],
  [350, 416, 0.56, 2],
] as const;
const LAMPS = [
  [66, 106, -0.5],
  [398, 104, -0.5],
  [112, 424, 0.2],
  [420, 322, 0.4],
] as const;

const isStreet = (x: number, y: number) =>
  x > 0 &&
  y > 0 &&
  x < TILE.width &&
  y < TILE.depth &&
  !BLOCKS.some(
    (block) => x > block.x && x < block.x + block.width && y > block.y && y < block.y + block.depth,
  );
const isStreetModel = (x: number, z: number) =>
  isStreet(x / K + TILE.width / 2, z / K + TILE.depth / 2);

/** A flat piece over `rect`, `high` above its foot at `low`. */
const slab = (
  [left, top, right, bottom]: Rect,
  low: number,
  high: number,
  color: string,
  look: Parameters<typeof box>[3] = {},
): Part =>
  box(
    [(right - left) * K, high, (bottom - top) * K],
    [atX((left + right) / 2), low, atZ((top + bottom) / 2)],
    color,
    look,
  );

/** The light stones along every side of a sidewalk that meets the street. */
function curbstones(rect: Rect): readonly Part[] {
  const [left, top, right, bottom] = rect;
  // They stand a little proud of the sidewalk, or the two would fight over the same pixels.
  const [middleX, middleY, wide, proud] = [(left + right) / 2, (top + bottom) / 2, 5, 0.4];
  const sides: readonly (readonly [number, number, Rect])[] = [
    [left - 1, middleY, [left - proud, top, left + wide, bottom]],
    [right + 1, middleY, [right - wide, top, right + proud, bottom]],
    [middleX, top - 1, [left, top - proud, right, top + wide]],
    [middleX, bottom + 1, [left, bottom - wide, right, bottom + proud]],
  ];
  return sides
    .filter(([x, y]) => isStreet(x, y))
    .map(([, , stone]) => slab(stone, -CURB, CURB + 0.06, CURBSTONE));
}

function ground(): readonly Part[] {
  const every = (from: number, to: number, step: number) =>
    Array.from({ length: Math.floor((to - from) / step) + 1 }, (_, index) => from + index * step);
  const paint = (rect: Rect) => slab(rect, -CURB, 0.25, PAINT);
  return [
    slab([0, 0, TILE.width, TILE.depth], -CURB - 9, 9, ASPHALT, { bevel: 0.8 }),
    ...SIDEWALKS.flatMap((rect) => [
      slab(rect, -CURB, CURB, PAVING, { finish: "paving" }),
      ...curbstones(rect),
    ]),
    ...[156, 292].flatMap((x) =>
      [126, 254].flatMap((top) =>
        every(top, top + 50, 11.4).map((y) => paint([x - 15, y, x + 15, y + 6])),
      ),
    ),
    ...[44, 388].flatMap((y) =>
      every(187, 260, 12.4).map((x) => paint([x, y - 15, x + 6, y + 15])),
    ),
    ...[82, 126, 326, 350].map((y) => paint([222.5, y, 225.5, y + 16])),
    slab([10, 198, 100, 234], 0, 0.5, GRASS, { bevel: 0.2 }),
    slab([346, 198, 430, 234], 0, 0.5, GRASS, { bevel: 0.2 }),
    slab([334, 328, 430, 430], 0, 0.5, GRASS, { bevel: 0.2 }),
  ];
}

function street({ finishes, spot }: Set): Group {
  const blocks = HOMES.map(([[left, top, right, bottom], height, style]): Block => ({
    x: atX(left),
    y: atZ(top),
    width: (right - left) * K,
    depth: (bottom - top) * K,
    height,
    style,
  }));
  const homes = buildHomes(finishes, blocks);
  homes.light((building, pane) => ((building * 7 + pane * 5) % 11 < 6 ? 0.9 : 0), []);
  const lamps = LAMPS.map(([x, y, turn]) => {
    const lamp = buildLamp(finishes, spot);
    lamp.shine(0.85);
    lamp.group.children.forEach((part) => {
      // Its pool of light must end on the sidewalk.
      const isPool =
        part instanceof Mesh &&
        (part.material as { blending?: number }).blending === AdditiveBlending;
      if (isPool) part.scale.setScalar(0.36);
    });
    return put(lamp.group, [atX(x), 0, atZ(y)], { turn, size: 0.78 });
  });
  const cars = [
    put(buildCar(finishes, 1, spot).group, [atX(64), -CURB, atZ(280)], {
      turn: Math.PI / 2,
      size: 0.82,
    }),
    put(buildCar(finishes, 4, spot).group, [atX(386), -CURB, atZ(152)], {
      turn: -Math.PI / 2,
      size: 0.82,
    }),
  ];
  return together(
    assemble(ground(), finishes),
    ...homes.groups,
    ...lamps,
    ...cars,
    ...TREES.map(([x, y, size, look]) =>
      // `put` sets the size, so the tree itself is built at its full one.
      put(buildTree(finishes, look, 1).group, [atX(x), 0, atZ(y)], { size }),
    ),
  );
}

const rampAt = ({ x, y, toStreet: [dx, dy] }: Spot): Ramp => ({
  axis: dx ? "x" : "y",
  middle: dx ? atZ(y) : atX(x),
  edge: dx ? atX(x) : atZ(y),
  inland: dx + dy > 0 ? -1 : 1,
  // Two ramps share a median, so theirs are shorter.
  run: y === 184 || y === 248 ? 15 : 20,
  halfWidth: 9,
});

function sidewalkPatch({ finishes }: Set, spot: Spot, share: 0 | 1): Object3D {
  const [left, top, right] = patchOf(spot);
  const corner = buildCorner(
    { left: atX(left), top: atZ(top), size: (right - left) * K },
    [rampAt(spot)],
    finishes.paving,
    isStreetModel,
  );
  corner.lower(share);
  return corner.mesh;
}

/** Stands at a spot with the street in front of it, so models can be placed by steps inland. */
function facing({ x, y, toStreet: [dx, dy] }: Spot, ...things: readonly Object3D[]): Group {
  return put(together(...things), [atX(x), 0, atZ(y)], { turn: Math.atan2(dx, dy) });
}

function build(set: Set, spot: Spot, look: Look): Object3D {
  const { finishes } = set;
  const boards = (turn: number, z: number) => {
    const { group, lamps } = barricade(finishes, stripedBoard());
    lamps.forEach(({ material }) => (material.emissiveIntensity = 2.6));
    return put(group, [0, 0, z], { turn, size: 0.78 });
  };
  const paving = (mended: 0 | 1) => {
    const slab = buildSlab(finishes);
    slab.mend(mended);
    return facing(spot, put(slab.group, [0, 0, -12], { size: 0.62 }));
  };
  if (look === "ramp") return buildDomes(finishes, rampAt(spot));
  if (look === "slab") return paving(1);
  if (look === "broken") return paving(0);
  if (look === "curb")
    return facing(
      spot,
      assemble([box([24, 0.6, 2.4], [0, 0, -1.3], "#ff8b78", { finish: "glow" })], finishes),
      boards(0, -8),
    );
  return facing(
    spot,
    boards(Math.PI / 2, -13),
    put(assemble([...cone(-10, -6), ...cone(10, -7)], finishes), [0, 0, 0]),
  );
}

/** Looks at the street just as `project` draws it, so the planner's markers stand where they should. */
function planCamera(): OrthographicCamera {
  const [across, down] = project(1000, 0);
  const elevation = Math.asin(down / across);
  const unit = (K * Math.SQRT1_2 * 1000) / across;
  const [halfWidth, halfHeight] = [(FRAME.width / 2) * unit, (FRAME.height / 2) * unit];
  const camera = new OrthographicCamera(-halfWidth, halfWidth, halfHeight, -halfHeight, 1, 3000);
  const middle = ((FRAME.top + FRAME.height / 2) * 1000) / down / 2;
  const [x, z] = [atX(middle), atZ(middle)];
  const away = 900;
  const flat = away * Math.cos(elevation) * Math.SQRT1_2;
  camera.position.set(x + flat, away * Math.sin(elevation), z + flat);
  camera.lookAt(x, 0, z);
  return camera;
}

function openStudio() {
  const canvas = document.createElement("canvas");
  const [width, height] = [FRAME.width * SCALE, FRAME.height * SCALE];
  const stage = createStage(canvas, { x: 0, z: 0 });
  const set: Set = { finishes: createFinishes(), spot: softSpot() };
  stage.fall(NIGHT);
  stage.scene.traverse((part) => {
    if (!("shadow" in part) || !part.castShadow) return;
    const { camera } = part.shadow as { camera: OrthographicCamera };
    Object.assign(camera, { left: -240, right: 240, top: 220, bottom: -220 });
  });
  stage.renderer.setPixelRatio(1);
  stage.renderer.setSize(width, height, false);
  const patches = SPOTS.map((spot) => sidewalkPatch(set, spot, 0));
  stage.scene.add(street(set), ...patches);
  const camera = planCamera();
  const film = document.createElement("canvas");
  Object.assign(film, { width, height });
  const pen = film.getContext("2d", { willReadFrequently: true })!;
  const snap = () => {
    stage.renderer.render(stage.scene, camera);
    pen.clearRect(0, 0, width, height);
    pen.drawImage(canvas, 0, 0);
    return pen.getImageData(0, 0, width, height);
  };
  return { stage, set, patches, film, snap };
}

export function shootStreet(): HTMLCanvasElement {
  const { stage, film, snap } = openStudio();
  snap();
  stage.dispose();
  return film;
}

/** Differences this small cannot be seen; one this large must not fall outside its cell. */
const [UNSEEN, SEEN] = [5, 40];

export function shootRepairs(): HTMLCanvasElement {
  const { stage, set, patches, snap } = openStudio();
  const before = snap();
  const sheet = document.createElement("canvas");
  const [cellWidth, cellHeight] = [CELL.width * SCALE, CELL.height * SCALE];
  Object.assign(sheet, { width: cellWidth * SPOTS.length, height: cellHeight * LOOKS.length });
  const pen = sheet.getContext("2d")!;
  SPOTS.forEach((spot, column) =>
    LOOKS.forEach((look, row) => {
      const things = [
        build(set, spot, look),
        ...(look === "ramp" ? [sidewalkPatch(set, spot, 1)] : []),
      ];
      const hidden = patches.filter(
        (_, index) => look === "ramp" && String(patchOf(SPOTS[index]!)) === String(patchOf(spot)),
      );
      hidden.forEach((patch) => (patch.visible = false));
      stage.scene.add(...things);
      const after = snap();
      stage.scene.remove(...things);
      hidden.forEach((patch) => (patch.visible = true));
      const [footX, footY] = markerFoot(spot);
      const left = Math.round((footX - FRAME.left - CELL.width / 2) * SCALE);
      const top = Math.round((footY - FRAME.top - CELL.foot) * SCALE);
      const cell = pen.createImageData(cellWidth, cellHeight);
      for (let at = 0; at < after.data.length; at += 4) {
        const change = [0, 1, 2, 3].reduce(
          (most, part) =>
            Math.max(most, Math.abs(after.data[at + part]! - before.data[at + part]!)),
          0,
        );
        if (change <= UNSEEN) continue;
        const [x, y] = [((at / 4) % after.width) - left, Math.floor(at / 4 / after.width) - top];
        if (x >= 0 && y >= 0 && x < cellWidth && y < cellHeight)
          cell.data.set(after.data.subarray(at, at + 4), (y * cellWidth + x) * 4);
        else if (change > SEEN)
          throw new Error(`${look} at ${spot.x},${spot.y} is larger than its cell: ${x},${y}`);
      }
      pen.putImageData(cell, column * cellWidth, row * cellHeight);
    }),
  );
  stage.dispose();
  return sheet;
}
