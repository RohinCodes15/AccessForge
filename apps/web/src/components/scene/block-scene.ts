import { MathUtils, PlaneGeometry, Mesh, MeshBasicMaterial, Vector3 } from "three";
import { snap } from "@/components/home/block-story";
import {
  looksOf,
  SPOTS,
  TRIP_SPOTS,
  type Look,
  type Spot,
  type Trip,
} from "@/components/planner/intersection";
import { STAGE_COLORS } from "@/lib/stage-colors";
import { createActors, wobble } from "./actors";
import {
  BLOCK_NIGHT,
  blockCamera,
  buildBlock,
  isWindowLit,
  MARKER_AT,
  placeOf,
  SHADOW_REACH,
} from "./block-models";
import { buildCurbs, buildRepair, createSupplies, type Repair } from "./block-repairs";
import {
  CAR_COLORS,
  carAt,
  reachOf,
  TRAVEL_SPEED,
  TRAVELER_SIZE,
  TRIP_ENDS,
  TRIP_LENGTH,
  tripAt,
} from "./block-trip";
import { createPace } from "./pace";
import { breathe, createStage, sharpenShadows, softSpot } from "./stage";
import { buildRibbon } from "./street-ground";
import { createFinishes } from "./street-kit";
import { buildBits, buildCar, buildRider } from "./street-movers";
import { createTrial } from "./trial";

// The planner's intersection, live: every barrier turns into its repair as a budget pays for it,
// and someone who was stopped at the curb goes on to the clinic.

/** What is to be seen at one place. */
export type ShownPlace = {
  readonly spot: Spot;
  readonly type: string;
  readonly isRepaired: boolean;
  /** Whether a number stands over it. */
  readonly isMarked: boolean;
};
export type BlockScene = {
  /** Shows these places, and how far the plan lets the traveller go past them. */
  readonly show: (places: readonly ShownPlace[], trip: Trip) => void;
  /** Moves in on a place, or back out. */
  readonly focus: (spot: Spot | null) => void;
  readonly swing: (angle: number, elevation: number) => void;
  readonly lean: (x: number, y: number) => void;
  readonly setAlive: (isAlive: boolean) => void;
  readonly setSeen: (isSeen: boolean) => void;
  readonly resize: () => void;
  readonly point: (x: number, y: number) => boolean;
  readonly leave: () => void;
  readonly poke: (x: number, y: number) => void;
  readonly dispose: () => void;
};
type Options = {
  /** Reduced motion: every change is shown finished, and nothing moves by itself. */
  readonly isStill: boolean;
  /** The scene has found this computer too slow to keep the block alive. */
  readonly onSettled: () => void;
  /** What the picture is seen through, which can be narrower than the picture. */
  readonly box: HTMLElement;
  /** Tells where a place's marker is, in pixels from where the drawing has it. */
  readonly onPlace: (spot: Spot, dx: number, dy: number) => void;
};

const FRAME_MS = 16;
const LONGEST_STEP_S = 0.08;
/** Half a marker, and a little air. */
const MARKER_ROOM_PX = 24;
/** How long the loop runs on after a change while the block is paused. */
const SETTLE_S = 1.4;
const REPAIR_S = 1.5;
/** Taking a repair away again is only a look back, so it goes faster. */
const UNDO_S = 0.7;
const LAND_S = 0.8;
/** The wait between two places that change together. */
const STAGGER_S = 0.16;
/** Buildings have windows on two walls, so nobody may walk round the back. */
const SWING = { angle: 0.6, down: 0.22, up: 0.42 } as const;
const LEAN = { angle: 0.09, elevation: 0.05 } as const;
const DUST = ["#c9d3d1", "#8fa3a6", "#e9eeec"] as const;
const SPARKS = ["#ffd58a", "#fff1cf", "#74e0ab"] as const;
const LEAF_BITS = ["#57b384", "#74c08a", "#3f9a73"] as const;

type Place = {
  readonly look: Look;
  readonly repair: Repair;
  isRepaired: boolean;
  /** Seconds before it starts on its way to what it should be. */
  wait: number;
  landed: number;
  mended: number;
};
const toward = (value: number, goal: number, step: number) =>
  value < goal ? Math.min(goal, value + step) : Math.max(goal, value - step);

/** Builds the block a piece at a time, so the page stays smooth while it does. */
export async function createBlockScene(
  canvas: HTMLCanvasElement,
  { box, isStill, onSettled, onPlace }: Options,
): Promise<BlockScene> {
  const stage = await createStage(canvas, { x: 0, z: 0 });
  const { renderer, scene } = stage;
  stage.fall(BLOCK_NIGHT);
  sharpenShadows(scene, SHADOW_REACH);
  const view = blockCamera();
  await breathe();
  const supplies = createSupplies({ finishes: createFinishes(), spot: softSpot() });
  const { finishes, spot: glow } = supplies;
  await breathe();
  const block = buildBlock(supplies);
  await breathe();
  const curbs = buildCurbs(supplies);
  await breathe();
  const cars = CAR_COLORS.map((color) => buildCar(finishes, color, glow));
  const rider = buildRider(finishes);
  rider.group.scale.setScalar(TRAVELER_SIZE);
  const bits = buildBits();
  await breathe();
  const heightOnTrip = (share: number) => {
    const { x, z, heading } = tripAt(share);
    return { x, y: z, heading, height: curbs.heightAt(x, z) };
  };
  // The strip of light lies on the ramps, so it is laid out with all of them built.
  SPOTS.forEach((spot) => curbs.lower(spot, 1));
  const route = buildRibbon(STAGE_COLORS.route, heightOnTrip);
  SPOTS.forEach((spot) => curbs.lower(spot, 0));
  curbs.settle();
  const ring = new Mesh(
    new PlaneGeometry(26, 26).rotateX(-Math.PI / 2),
    new MeshBasicMaterial({
      map: glow,
      color: STAGE_COLORS.route,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    }),
  );
  scene.add(
    block.group,
    curbs.group,
    route.group,
    ring,
    rider.group,
    bits.mesh,
    ...cars.map(({ group }) => group),
  );
  await breathe();
  // One of each kind is there while the shaders are built, so that no repair has to wait for its own.
  const samples = (["curb", "obstacle", "broken"] as const).map((look, index) => {
    const sample = buildRepair(supplies, SPOTS[index]!, look, curbs);
    sample.group.traverse((part) => (part.visible = true));
    scene.add(sample.group);
    return sample;
  });
  await stage.prepare(view.camera);
  samples.forEach((sample) => sample.dispose());
  curbs.settle();

  const places = new Map<Spot, Place>();
  let wanted: ReadonlyMap<Spot, ShownPlace> = new Map();
  /** Everything built so far, for the next plan that needs it. */
  const built = new Map<string, Repair>();
  const repairAt = (spot: Spot, look: Look): Repair => {
    const key = `${spot.x} ${spot.y} ${look}`;
    const known = built.get(key);
    if (known) return known;
    const repair = buildRepair(supplies, spot, look, curbs);
    built.set(key, repair);
    scene.add(repair.group);
    return repair;
  };
  const actors = createActors(isStill);
  const trial = createTrial();
  const pace = createPace();
  let clock = 0;
  let isAlive = !isStill;
  let isSeen = true;
  let frame = 0;
  let last: number | null = null;
  /** When the last frame came, whether or not it was drawn. */
  let came: number | null = null;
  let awakeUntil = 0;
  let [width, height] = [1, 1];
  /** Where a marker can stand and be seen whole, in pixels of the picture. */
  let room = { left: 0, right: 1, top: 0, bottom: 1 };
  let hasShown = false;
  let travelled = 0;
  let rolled = 0;
  let trip: Trip = "none";
  let isArrived = false;
  let isInClinic = false;
  let greeting = 0;
  const looks = { angle: 0, elevation: 0, leanX: 0, leanY: 0, close: 0 };
  const now = { ...looks };
  const focused = new Vector3();
  const focusGoal = new Vector3();

  const burst = (
    at: Vector3,
    count: number,
    colors: readonly string[],
    { up = 16, fall = 46, spread = 10 } = {},
  ) => {
    if (!isStill) bits.burst({ at, count, colors, spread, up, fall }, clock);
  };

  let cityWave = 0;
  const [homes] = block.homes.groups;
  actors.add(homes!, [68, 62, 36], 1.6, (share, hover) => {
    cityWave = share;
    const squash = wobble(share, 2.5) * 0.05;
    homes!.scale.set(1 + squash, 1 - squash * 1.3 + hover * 0.015, 1 + squash);
  });
  const { size: houseSize } = { size: block.house.scale.x };
  actors.add(block.house, [90, 60, 62], 1.4, (share, hover) => {
    const squash = wobble(share, 2) * 0.06;
    block.house.scale.set(
      houseSize * (1 + squash),
      houseSize * (1 - squash * 1.4 + hover * 0.02),
      houseSize * (1 + squash),
    );
  });
  let doors = 0;
  actors.add(block.clinic.stand, [74, 76, 66], 2, (share, hover) => {
    doors = !isAlive ? Number(isInClinic) : MathUtils.lerp(doors, Number(isInClinic), 0.08);
    block.clinic.play(
      0.35 + doors * 0.65,
      Math.max(doors, hover * 0.35, Math.sin(share * Math.PI)),
      MathUtils.smootherstep(share, 0, 0.8),
    );
  });
  let splash = 0;
  actors.add(block.fountain.group, [42, 26, 42], 2.2, (share, hover) => {
    splash = Math.sin(share * Math.PI) * 34 + hover * 6;
  });
  block.trees.forEach(({ group, crown }, index) => {
    actors.add(
      group,
      [32, 46, 32],
      1.3,
      (share, hover) => {
        const breeze = Math.sin(clock * 1.1 + index * 1.7) * 0.03;
        crown.rotation.set(breeze + wobble(share, 4) * 0.2, 0, breeze * 0.8);
        crown.scale.setScalar(1 + hover * 0.05 + Math.abs(wobble(share, 3)) * 0.06);
      },
      { onPoke: () => burst(group.position.clone().setY(18), 20, LEAF_BITS, { fall: 5 }) },
    );
  });
  actors.add(rider.group, [20, 34, 22], 2.2, (share) => (greeting = share));

  /** Builds one place that is still missing. All of them in one frame would be felt. */
  function addNext(): boolean {
    const next = [...wanted.values()].find(({ spot }) => !places.has(spot));
    if (!next) return false;
    const { spot, type, isRepaired, isMarked } = next;
    const look = looksOf(type).barrier;
    const repair = repairAt(spot, look);
    repair.group.visible = true;
    repair.mark(isMarked);
    // What the picture already showed is simply there. Only what comes later drops in.
    const [landed, mended] = hasShown ? [0, 0] : [1, Number(isRepaired)];
    places.set(spot, { look, repair, isRepaired, wait: 0, landed, mended });
    return true;
  }

  /** Moves one place on toward what it should be, and lets the ground answer. */
  function work({ repair, ...was }: Place, place: Place, seconds: number): void {
    const { spot } = repair;
    place.wait = Math.max(0, was.wait - seconds);
    const step = place.wait ? 0 : seconds;
    place.landed = toward(was.landed, 1, step / LAND_S);
    const goal = place.isRepaired && place.landed === 1 ? 1 : 0;
    place.mended = toward(was.mended, goal, step / (goal ? REPAIR_S : UNDO_S));
    const passes = (at: number, from: number, to: number) => from < at && to >= at;
    if (passes(0.55, was.landed, place.landed)) burst(placeOf(spot, 1), 9, DUST);
    if (passes(0.3, was.mended, place.mended)) burst(placeOf(spot, 1), 16, DUST);
    if (passes(0.8, was.mended, place.mended))
      burst(placeOf(spot, 5), 14, SPARKS, { up: 26, fall: 38 });
    repair.play(place.landed, place.mended, isAlive ? clock : null);
  }

  /** A barrier stands until its ramp or slab is ready to be used. */
  const isBlocked = (spot: Spot) => {
    const place = places.get(spot);
    return place !== undefined && place.mended < 0.9;
  };

  let lit = 0;
  function playTrip(seconds: number): void {
    const reach = reachOf(trip, isBlocked);
    const isOpen = trip !== "none" && reach === TRIP_ENDS[trip];
    // A barrier that is back on the way sends the traveller home, unseen.
    if (travelled > reach + 0.02) {
      travelled = 0;
      rolled = 0;
    }
    const before = travelled;
    // Without the loop there is no way to follow the trip, so it is shown finished.
    const goal = !isAlive
      ? reach
      : toward(travelled, reach, (seconds * TRAVEL_SPEED) / TRIP_LENGTH);
    travelled = goal;
    isArrived = isOpen && travelled === reach;
    isInClinic = isArrived && trip === "clinic";
    const moved = (travelled - before) * TRIP_LENGTH;
    rolled += moved / TRAVELER_SIZE;
    const [back, front] = [tripAt(travelled - 0.018), tripAt(travelled + 0.018)];
    const [low, high] = [curbs.heightAt(back.x, back.z), curbs.heightAt(front.x, front.z)];
    const { x, z, heading } = tripAt(travelled);
    rider.group.position.set(x, (low + high) / 2, z);
    const pitch = Math.atan2(low - high, 0.036 * TRIP_LENGTH);
    rider.group.rotation.set(pitch, isInClinic ? Math.PI : heading, 0, "YXZ");
    rider.roll(rolled, moved > 0);
    rider.wave(greeting);
    lit = !isAlive ? Number(isOpen) : toward(lit, Number(isOpen), seconds / 1.6);
    route.draw(lit * TRIP_ENDS[trip], Math.min(1, lit * 3) * 0.85);
    // Whoever cannot go on is easy to find.
    const pulse = isAlive ? (clock * 0.8) % 1 : 0.4;
    ring.position.set(x, curbs.heightAt(x, z) + 0.9, z);
    ring.scale.setScalar(0.6 + pulse);
    ring.material.color.set(isOpen ? STAGE_COLORS.route : STAGE_COLORS.error);
    ring.material.opacity = isArrived ? 0 : (1 - pulse) * 0.7;
  }

  function drive(): void {
    cars.forEach(({ group }, index) => {
      const { x, z, heading, size } = carAt(index, clock + 3);
      group.visible = size > 0;
      group.position.set(x, -4, z);
      group.rotation.y = heading;
      group.scale.setScalar(Math.max(0.001, 0.8 * snap(size)));
    });
  }

  const marker = new Vector3();
  const home = blockCamera().camera;
  function placeMarkers(): void {
    places.forEach(({ repair: { spot } }) => {
      marker.copy(placeOf(spot, MARKER_AT)).project(view.camera);
      // One that the close-up leaves outside waits at the edge, where it can still be reached.
      const x = MathUtils.clamp(((marker.x + 1) / 2) * width, room.left, room.right);
      const y = MathUtils.clamp(((1 - marker.y) / 2) * height, room.top, room.bottom);
      marker.copy(placeOf(spot, MARKER_AT)).project(home);
      onPlace(spot, x - ((marker.x + 1) / 2) * width, y - ((1 - marker.y) / 2) * height);
    });
  }

  function look(seconds: number): void {
    const follow = isStill ? 1 : 1 - Math.exp(-seconds * 6);
    for (const key of Object.keys(looks) as (keyof typeof looks)[])
      now[key] += (looks[key] - now[key]) * follow;
    focused.lerp(focusGoal, follow);
    view.aim(
      now.angle + now.leanX * LEAN.angle,
      now.elevation + now.leanY * LEAN.elevation,
      focused,
      now.close,
    );
  }

  function draw(seconds: number): void {
    addNext();
    places.forEach((place) => work({ ...place }, place, isStill ? 60 : seconds));
    curbs.settle();
    playTrip(seconds);
    drive();
    actors.play(seconds);
    block.homes.light((_, pane) => (isWindowLit(pane) ? 0.9 : 0), [cityWave]);
    block.fountain.flow(clock + 1.3, 9 + splash);
    bits.move(clock);
    look(seconds);
    renderer.render(scene, view.camera);
    placeMarkers();
  }

  const isWorking = () =>
    places.size < wanted.size ||
    [...places.values()].some(
      ({ landed, mended, isRepaired }) => landed < 1 || mended !== Number(isRepaired),
    );
  function tick(time: number): void {
    frame = 0;
    if (!isSeen) return;
    const elapsed = came === null ? FRAME_MS : time - came;
    came = time;
    if (pace.givesWay(elapsed)) {
      run();
      return;
    }
    const seconds = Math.min((last === null ? FRAME_MS : time - last) / 1000, LONGEST_STEP_S);
    last = time;
    clock += seconds;
    draw(seconds);
    if (isAlive && trial.isTooSlow(elapsed)) {
      // Too slow here: keep the repairs and the clicks, and let the street itself stand still.
      isAlive = false;
      stage.simplify(width, height);
      draw(0);
      onSettled();
    }
    if (isAlive || time < awakeUntil || actors.isPlaying() || isWorking()) run();
    else last = came = null;
  }
  function run(): void {
    if (!frame) frame = requestAnimationFrame(tick);
  }
  /** Draws whatever has changed: at once with reduced motion, otherwise over the next moments. */
  function wake(): void {
    if (!isSeen) return;
    if (isStill) {
      draw(0);
      return;
    }
    awakeUntil = performance.now() + SETTLE_S * 1000;
    run();
  }

  return {
    show(shown, nextTrip) {
      trip = nextTrip;
      wanted = new Map(shown.map((item) => [item.spot, item]));
      places.forEach(({ repair, look }, spot) => {
        const next = wanted.get(spot);
        if (next && looksOf(next.type).barrier === look) return;
        repair.group.visible = false;
        curbs.lower(spot, 0);
        places.delete(spot);
      });
      curbs.setOld(!wanted.has(TRIP_SPOTS.curb));
      let turn = 0;
      wanted.forEach(({ spot, isRepaired, isMarked }) => {
        const own = places.get(spot);
        own?.repair.mark(isMarked);
        if (!own || own.isRepaired === isRepaired) return;
        Object.assign(own, { isRepaired, wait: turn * STAGGER_S });
        turn += 1;
      });
      if (!hasShown || isStill) while (addNext());
      hasShown = true;
      wake();
    },
    focus(spot) {
      looks.close = spot ? 1 : 0;
      if (spot) focusGoal.copy(placeOf(spot));
      if (spot && now.close < 0.05) focused.copy(focusGoal);
      wake();
    },
    swing(angle, elevation) {
      looks.angle = MathUtils.clamp(looks.angle + angle, -SWING.angle, SWING.angle);
      looks.elevation = MathUtils.clamp(looks.elevation + elevation, -SWING.down, SWING.up);
      wake();
    },
    lean(x, y) {
      Object.assign(looks, { leanX: x, leanY: -y });
      wake();
    },
    setAlive(willLive) {
      isAlive = willLive && !isStill;
      trial.reset();
      wake();
    },
    setSeen(willBeSeen) {
      isSeen = willBeSeen;
      last = came = null;
      trial.reset();
      if (isSeen) wake();
    },
    resize() {
      width = canvas.clientWidth || 1;
      height = canvas.clientHeight || 1;
      const [picture, seen] = [canvas.getBoundingClientRect(), box.getBoundingClientRect()];
      room = {
        left: seen.left - picture.left + MARKER_ROOM_PX,
        right: seen.right - picture.left - MARKER_ROOM_PX,
        top: MARKER_ROOM_PX,
        bottom: height - MARKER_ROOM_PX,
      };
      stage.resize(width, height);
      draw(0);
    },
    point(x, y) {
      const { isOnSomething, hasChanged } = actors.point(view.camera, x, y);
      if (hasChanged) wake();
      return isOnSomething;
    },
    leave() {
      actors.leave();
      wake();
    },
    poke(x, y) {
      if (actors.poke(view.camera, x, y)) wake();
    },
    dispose() {
      isSeen = false;
      cancelAnimationFrame(frame);
      places.forEach(({ repair: { spot } }) => onPlace(spot, 0, 0));
      stage.dispose();
      glow.dispose();
    },
  };
}
