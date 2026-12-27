import {
  AdditiveBlending,
  BufferGeometry,
  Group,
  Material,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  type MeshStandardMaterial,
  type Object3D,
} from "three";
import { clamp, drop, snap } from "@/components/home/block-story";
import type { Ramp } from "@/components/home/story-path";
import { rampShare } from "@/components/home/story-path";
import { SPOTS, TRIP_SPOTS, type Look, type Spot } from "@/components/planner/intersection";
import { atX, atZ, CURB, isStreet, K, type Rect } from "./block-ground";
import { MARKER_AT, OLD_RAMP, put, together, type Set } from "./block-models";
import { buildCorner } from "./street-ground";
import { assemble, box, post } from "./street-kit";
import { barricade, buildDomes, buildSlab, cone, stripedBoard } from "./street-repairs";

// The barriers of the planner's intersection, and how each turns into its repair.

const isStreetModel = (x: number, z: number) => isStreet(x / K + 220, z / K + 220);
const isOnMedian = ({ y }: Spot) => y === 184 || y === 248;

/** The squares of sidewalk that ramps are cut into; both sides of a median share one. */
function patchOf(spot: Spot): Rect {
  const { x, y, toStreet } = spot;
  const [dx] = toStreet;
  if (isOnMedian(spot)) return x < 220 ? [116, 184, 180, 248] : [268, 184, 332, 248];
  if (dx) return dx > 0 ? [132, y - 24, 180, y + 24] : [268, y - 24, 316, y + 24];
  const top = y === 120 ? 72 : 312;
  return [x - 24, top, x + 24, top + 48];
}

const rampAt = (spot: Spot): Ramp => {
  const {
    x,
    y,
    toStreet: [dx, dy],
  } = spot;
  return {
    axis: dx ? "x" : "y",
    middle: dx ? atZ(y) : atX(x),
    edge: dx ? atX(x) : atZ(y),
    inland: dx + dy > 0 ? -1 : 1,
    // Two ramps share a median, so theirs are shorter.
    run: isOnMedian(spot) ? 15 : 20,
    halfWidth: 9,
  };
};

export type Curbs = {
  readonly group: Group;
  /** Sinks the curb at one place into a ramp. Takes effect with the next `settle`. */
  readonly lower: (spot: Spot, share: number) => void;
  /** Whether the first curb on the trip has had a ramp all along. */
  readonly setOld: (isOld: boolean) => void;
  readonly settle: () => void;
  /** The height of the ground here, as the curbs are now. */
  readonly heightAt: (x: number, z: number) => number;
};

/** The sidewalk at every curb where a ramp can come, with the one that was always there. */
export function buildCurbs({ finishes }: Set): Curbs {
  const places = [...SPOTS, OLD_RAMP].map((spot) => ({
    spot,
    ramp: rampAt(spot),
    rect: patchOf(spot),
  }));
  const shares = new Map<Spot, number>(places.map(({ spot }) => [spot, 0]));
  shares.set(OLD_RAMP, 1);
  const patches = [...new Set(places.map(({ rect }) => String(rect)))].map((key) => {
    const own = places.filter(({ rect }) => String(rect) === key);
    const [left, top, right] = own[0]!.rect;
    const corner = buildCorner(
      { left: atX(left), top: atZ(top), size: (right - left) * K },
      own.map(({ ramp }) => ramp),
      finishes.paving,
      isStreetModel,
    );
    return { corner, own, shown: "" };
  });
  const settle = () =>
    patches.forEach((patch) => {
      const wanted = patch.own.map(({ spot }) => shares.get(spot)!);
      if (patch.shown === String(wanted)) return;
      patch.shown = String(wanted);
      patch.corner.lower(...wanted);
    });
  settle();
  const oldDomes = buildDomes(finishes, rampAt(TRIP_SPOTS.curb), true);
  oldDomes.visible = false;
  return {
    group: together(
      ...patches.map(({ corner }) => corner.mesh),
      buildDomes(finishes, rampAt(OLD_RAMP), true),
      oldDomes,
    ),
    setOld(isOld) {
      oldDomes.visible = isOld;
      if (isOld) shares.set(TRIP_SPOTS.curb, 1);
    },
    lower: (spot, share) => void shares.set(spot, share * share * (3 - 2 * share)),
    settle,
    heightAt: (x, z) =>
      isStreetModel(x, z)
        ? -CURB
        : -CURB *
          Math.max(...places.map(({ spot, ramp }) => shares.get(spot)! * rampShare(ramp, x, z))),
  };
}

/** Stands at a spot with the street in front of it, so models can be placed by steps inland. */
const facing = ({ x, y, toStreet: [dx, dy] }: Spot, ...things: readonly Object3D[]): Group =>
  put(together(...things), [atX(x), 0, atZ(y)], { turn: Math.atan2(dx, dy) });

/** What every repair shares, so that a new one needs nothing new from the graphics chip. */
export type Supplies = Set & {
  readonly stripes: MeshStandardMaterial;
  readonly pool: MeshBasicMaterial;
};
export const createSupplies = (set: Set): Supplies => ({
  ...set,
  stripes: stripedBoard(),
  pool: new MeshBasicMaterial({
    map: set.spot,
    color: "#ffb347",
    transparent: true,
    opacity: 0.3,
    blending: AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  }),
});

/** The two small lamps of a repair: how far to its sides, and how far in from the curb. */
export const BOLLARDS = { aside: 12.4, inland: 3.4 } as const;
const FALL = 60;
const BOARD_SIZE = 0.78;
const [BRASS, IRON, WARNING] = ["#ffd58a", "#2c444c", "#ff8b78"];
/** The parts of a repair, as shares of the time it takes. */
const STEPS = {
  clear: [0, 0.3],
  lower: [0.16, 0.6],
  domes: [0.55, 0.82],
  mend: [0.08, 0.86],
  lights: [0.72, 1],
} as const;
const during = (share: number, [from, to]: readonly [number, number]) =>
  clamp((share - from) / (to - from));

export type Repair = {
  readonly group: Group;
  readonly spot: Spot;
  /** Whether a number stands over it, on a pole. */
  readonly mark: (isMarked: boolean) => void;
  /** How far the barrier has come down, how far its repair has got, each 0 to 1, and the time. */
  readonly play: (landed: number, mended: number, clock: number | null) => void;
  readonly dispose: () => void;
};

/** One barrier at its place, and all that takes its place. */
export function buildRepair(supplies: Supplies, spot: Spot, look: Look, curbs: Curbs): Repair {
  const { finishes, stripes, pool } = supplies;
  const isRamp = look === "curb";
  const sign = barricade(finishes, stripes);
  put(sign.group, [0, 0, isRamp ? -8 : -13], { turn: isRamp ? 0 : Math.PI / 2, size: BOARD_SIZE });
  const cones = assemble([...cone(-10, -6), ...cone(10, -7)], finishes);
  const edge = assemble([box([24, 0.6, 2.4], [0, 0, -1.3], WARNING, { finish: "glow" })], finishes);
  const inWay = look === "obstacle" ? [sign.group, cones] : isRamp ? [sign.group] : [];
  const barrier = together(...inWay);
  edge.visible = isRamp;

  const domes = isRamp ? buildDomes(finishes, rampAt(spot)) : null;
  const slab = isRamp ? null : buildSlab(finishes);
  if (slab) put(slab.group, [0, 0, -12], { size: 0.62 });
  // Two small lamps beside the repair, and the pole of its number.
  const lights = [-BOLLARDS.aside, BOLLARDS.aside].map((x) => {
    const lamp = together(
      assemble(
        [
          post([0.9, 1.3, 7], [0, 0, 0], IRON, { sides: 12 }),
          post([1.25, 1.25, 1.8], [0, 7, 0], "#ffe2a3", { sides: 14, finish: "glow" }),
          post([0.4, 1.7, 1], [0, 8.8, 0], IRON, { sides: 14 }),
        ],
        finishes,
      ),
    );
    return put(lamp, [x, 0, -BOLLARDS.inland]);
  });
  const glow = new Mesh(new PlaneGeometry(1, 1).rotateX(-Math.PI / 2), pool);
  glow.position.set(0, 0.8, -6);
  const pole = assemble(
    [post([0.32, 0.32, MARKER_AT - 4], [0, 0, 0], BRASS, { finish: "metal", sides: 8 })],
    finishes,
  );
  const group = together(
    facing(spot, barrier, edge, ...lights, glow, pole, ...(slab ? [slab.group] : [])),
    ...(domes ? [domes] : []),
  );
  return {
    group,
    spot,
    mark: (isMarked) => void (pole.visible = isMarked),
    play(landed, mended, clock) {
      const cleared = during(mended, STEPS.clear);
      barrier.visible = landed > 0 && cleared < 1;
      barrier.position.y = drop(landed) * FALL + cleared ** 2 * 34;
      barrier.scale.setScalar(Math.max(0.001, 1 - cleared ** 3));
      sign.lamps.forEach(({ material }, side) => {
        const isOn = clock === null || Math.sin(clock * 5.5 + side * Math.PI + spot.x) > 0;
        material.emissiveIntensity = isOn ? 2.8 : 0.15;
      });
      edge.visible = isRamp && landed > 0.5 && cleared < 0.6;
      if (domes) {
        const set = during(mended, STEPS.domes);
        domes.visible = set > 0;
        domes.scale.setScalar(Math.max(0.001, snap(set)));
      }
      if (isRamp) curbs.lower(spot, during(mended, STEPS.lower));
      if (slab) {
        // Something in the way leaves a sound sidewalk behind; only a broken one needs new paving.
        slab.group.visible = look === "broken" ? landed > 0.5 : mended > 0;
        slab.mend(look === "broken" ? during(mended, STEPS.mend) : Math.max(0.41, mended));
      }
      const lit = during(mended, STEPS.lights);
      lights.forEach((lamp, index) => {
        const up = snap(clamp(lit * 1.25 - index * 0.25));
        lamp.visible = lit > 0;
        lamp.scale.setScalar(Math.max(0.001, up));
      });
      glow.visible = lit > 0;
      glow.scale.setScalar(Math.max(0.001, 52 * snap(lit)));
      // It comes down onto the ramp with the curb.
      glow.position.y = isRamp ? 0.7 : 1.4;
      pole.scale.y = Math.max(0.001, clamp(landed * 2));
    },
    dispose: () => {
      curbs.lower(spot, 0);
      group.removeFromParent();
      discard(group, new Set([...Object.values(finishes), stripes, pool]));
    },
  };
}

/** Puts away a model, but not the materials it shares. */
function discard(model: Object3D, shared: ReadonlySet<Material>): void {
  model.traverse((part) => {
    if (!(part instanceof Mesh)) return;
    (part.geometry as BufferGeometry).dispose();
    const material = part.material as Material;
    if (!shared.has(material)) material.dispose();
  });
}
