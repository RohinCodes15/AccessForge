import {
  CELL,
  FRAME,
  LOOKS,
  markerFoot,
  SPOTS,
  type Look,
  type Spot,
} from "@/components/planner/intersection";
import {
  BLOCK_NIGHT,
  blockCamera,
  buildBlock,
  SHADOW_REACH,
  type Set,
} from "@/components/scene/block-models";
import {
  buildCurbs,
  buildRepair,
  createSupplies,
  type Curbs,
  type Repair,
  type Supplies,
} from "@/components/scene/block-repairs";
import { createStage, sharpenShadows, softSpot } from "@/components/scene/stage";
import { createFinishes } from "@/components/scene/street-kit";

// The planner's intersection, as two pictures for where it cannot be live: the street as it is, and
// a sheet with what each barrier and repair changes in it. A cell of the sheet holds only the pixels
// that differ from the street, so laid over it they look as if they had been photographed together,
// shadows and all.

/** Pixels for each unit of the drawing, for sharp screens. */
const SCALE = 2;

/** One barrier or repair, finished, at its place. */
function build(supplies: Supplies, spot: Spot, look: Look, curbs: Curbs): Repair {
  const isDone = look === "ramp" || look === "slab";
  const barrier = look === "ramp" ? "curb" : look === "slab" ? "obstacle" : look;
  const repair = buildRepair(supplies, spot, barrier, curbs);
  repair.mark(false);
  repair.play(1, isDone ? 1 : 0, null);
  curbs.settle();
  return repair;
}

async function openStudio() {
  const canvas = document.createElement("canvas");
  const [width, height] = [FRAME.width * SCALE, FRAME.height * SCALE];
  const stage = await createStage(canvas, { x: 0, z: 0 });
  const set: Set = { finishes: createFinishes(), spot: softSpot() };
  stage.fall(BLOCK_NIGHT);
  sharpenShadows(stage.scene, SHADOW_REACH);
  stage.renderer.setPixelRatio(1);
  stage.renderer.setSize(width, height, false);
  const curbs = buildCurbs(set);
  stage.scene.add(buildBlock(set).group, curbs.group);
  const { camera } = blockCamera();
  const film = document.createElement("canvas");
  Object.assign(film, { width, height });
  const pen = film.getContext("2d", { willReadFrequently: true })!;
  const snap = () => {
    stage.renderer.render(stage.scene, camera);
    pen.clearRect(0, 0, width, height);
    pen.drawImage(canvas, 0, 0);
    return pen.getImageData(0, 0, width, height);
  };
  return { stage, supplies: createSupplies(set), curbs, film, snap };
}

export async function shootStreet(): Promise<HTMLCanvasElement> {
  const { stage, film, snap } = await openStudio();
  snap();
  stage.dispose();
  return film;
}

/** Differences this small cannot be seen; one this large must not fall outside its cell. */
const [UNSEEN, SEEN] = [5, 40];

export async function shootRepairs(): Promise<HTMLCanvasElement> {
  const { stage, supplies, curbs, snap } = await openStudio();
  const before = snap();
  const sheet = document.createElement("canvas");
  const [cellWidth, cellHeight] = [CELL.width * SCALE, CELL.height * SCALE];
  Object.assign(sheet, { width: cellWidth * SPOTS.length, height: cellHeight * LOOKS.length });
  const pen = sheet.getContext("2d")!;
  SPOTS.forEach((spot, column) =>
    LOOKS.forEach((look, row) => {
      const repair = build(supplies, spot, look, curbs);
      stage.scene.add(repair.group);
      const after = snap();
      repair.dispose();
      curbs.settle();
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
