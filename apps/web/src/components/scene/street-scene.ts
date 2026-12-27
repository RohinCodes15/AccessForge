import { MathUtils, Vector3 } from "three";
import {
  BLOCKED_AT,
  clamp,
  drop,
  LEG_STARTS,
  snap,
  stageProgress,
  STORY_BARRIERS,
  STORY_PEOPLE,
  turn,
} from "@/components/home/block-story";
import { poseAt, rampOf } from "@/components/home/story-path";
import {
  advance,
  LANE_LENGTH,
  placeOf,
  signalsAt,
  type Car,
  type Signals,
} from "@/components/home/street-traffic";
import { STAGE_COLORS } from "@/lib/stage-colors";
import { createActors, wobble } from "./actors";
import { breathe, createStage, softSpot } from "./stage";
import { createTrial } from "./trial";
import { createStreetCamera, type Shot } from "./street-camera";
import { buildFountain, buildLamps, buildTrees } from "./street-greenery";
import { buildBlockedLine, buildCorners, buildGround, buildLine } from "./street-ground";
import { buildHomes, buildHouse, BUILDINGS, eveningWindow, personAt } from "./street-homes";
import { createFinishes } from "./street-kit";
import { buildLibrary, LIBRARY_DOOR } from "./street-library";
import {
  buildBits,
  buildBooks,
  buildCar,
  buildRider,
  buildSignal,
  buildSmoke,
  headingOf,
} from "./street-movers";
import { buildCurbGlow, buildDomes, buildMarkers, buildSlab } from "./street-repairs";

// The story's street corner as a small living model. Scrolling plays the story; everything else
// (cars, trees, smoke, water) runs by itself and answers a click. Loaded on demand by StreetStage.

export type LabelId = "home" | "library" | (typeof STORY_BARRIERS)[number]["id"];
export type StreetScene = {
  readonly resize: () => void;
  readonly setProgress: (progress: number) => void;
  /** Whether the street moves by itself. The story and clicks work either way. */
  readonly setAlive: (isAlive: boolean) => void;
  readonly setSeen: (isSeen: boolean) => void;
  /** Swings the view, in radians. */
  readonly swing: (angle: number, elevation: number) => void;
  /** Points at a place in the picture, each from -1 to 1. Says whether something there answers. */
  readonly point: (x: number, y: number) => boolean;
  readonly leave: () => void;
  readonly poke: (x: number, y: number) => void;
  /** Sets off the next thing in turn, for people who do not use a pointer. */
  readonly pokeNext: () => void;
  readonly dispose: () => void;
};
/** One view of the street with its own part of the story, which plays by itself once. */
export type StreetView = {
  readonly shot: Shot;
  readonly from: number;
  readonly to: number;
  /** Lamps and windows are on, whatever the story has come to. */
  readonly isEvening?: boolean;
};
type Options = {
  /** Reduced motion: every change is shown finished, and nothing moves by itself. */
  readonly isStill: boolean;
  readonly labels: Readonly<Partial<Record<LabelId, HTMLElement>>>;
  /** The scene has found this computer too slow to keep the street alive. */
  readonly onSettled: () => void;
  /** Without one, the story follows `setProgress`. */
  readonly fixed?: StreetView;
};

const INTRO_S = 2.1;
const LONGEST_STEP_S = 0.05;
/** How long the loop runs on after a change when the street is not moving by itself. */
const SETTLE_S = 1.2;
/** The part of the "route stops" passage in which the traveller still moves. */
const WALK_SHARE = 0.7;
const FALL_HEIGHT = 170;
/** How dark it is, from 0 to 1, in a view set in the evening. */
const EVENING = 0.6;
/** When a view's own part of the story starts, and how long it plays, in seconds. */
const PASSAGE = { after: 1.1, length: 4.2 } as const;

const CAR_COUNT = 7;
const DUST = ["#c9d3d1", "#8fa3a6", "#e9eeec"] as const;
const LEAF_BITS = ["#57b384", "#74c08a", "#3f9a73", "#ffb93b"] as const;

/** How far the traveller gets before the first missing ramp, by this point of the story. */
const walkedAt = (progress: number) => clamp(stageProgress(progress, 1) / WALK_SHARE) * BLOCKED_AT;
/** Where on the trip the traveller should be. */
function goalAt(progress: number): number {
  const opened = stageProgress(progress, 4);
  return opened > 0 ? Math.max(BLOCKED_AT, opened) : walkedAt(progress);
}

/** Builds the street a piece at a time, so the page stays smooth while it does. */
export async function createStreetScene(
  canvas: HTMLCanvasElement,
  { isStill, labels, onSettled, fixed }: Options,
): Promise<StreetScene> {
  const stage = await createStage(canvas, { x: 250, z: 190 });
  const { renderer, scene } = stage;
  const view = createStreetCamera(fixed?.shot);

  const finishes = createFinishes();
  const spot = softSpot();
  await breathe();
  const homes = buildHomes(finishes);
  await breathe();
  const house = buildHouse(finishes);
  await breathe();
  const library = buildLibrary(finishes);
  await breathe();
  const trees = buildTrees(finishes);
  const lamps = buildLamps(finishes, spot);
  await breathe();
  const fountain = buildFountain(finishes);
  await breathe();
  const corners = buildCorners(finishes);
  const slab = buildSlab(finishes);
  await breathe();
  const markers = buildMarkers(finishes);
  const domes = (["ramp-near", "ramp-far"] as const).map((id) => buildDomes(finishes, rampOf(id)));
  const curbs = (["ramp-near", "ramp-far"] as const).map((id) => buildCurbGlow(id, finishes));
  const blockedLine = buildBlockedLine();
  const openLine = buildLine(STAGE_COLORS.route);
  await breathe();
  const rider = buildRider(finishes);
  const signal = buildSignal(finishes);
  const smoke = buildSmoke();
  const books = buildBooks(finishes);
  await breathe();
  const bits = buildBits();
  const cars = Array.from({ length: CAR_COUNT }, (_, index) => buildCar(finishes, index, spot));
  await breathe();
  scene.add(
    buildGround(finishes),
    corners.existing.mesh,
    corners.near.mesh,
    corners.far.mesh,
    ...(["existing-cross", "existing-side"] as const).map((id) =>
      buildDomes(finishes, rampOf(id), true),
    ),
    ...domes,
    ...curbs,
    ...homes.groups,
    house,
    library.group,
    ...trees.map(({ group }) => group),
    ...lamps.map(({ group }) => group),
    fountain.group,
    slab.group,
    ...markers.map(({ group }) => group),
    blockedLine.group,
    openLine.group,
    rider.group,
    signal.group,
    smoke.mesh,
    books.group,
    bits.mesh,
    ...cars.map(({ group }) => group),
  );

  await breathe();
  await stage.prepare(view.camera);

  let clock = 0;
  let wanted = (isStill ? fixed?.to : fixed?.from) ?? 0;
  let progress = wanted;
  let intro = isStill ? INTRO_S : 0;
  let isAlive = !isStill;
  let isSeen = true;
  let frame = 0;
  let last: number | null = null;
  let awakeUntil = 0;
  let width = 1;
  let height = 1;
  let rolled = 0;
  let riderShare = goalAt(progress);
  let traffic: readonly Car[] = Array.from({ length: CAR_COUNT }, (_, index) => ({
    lane: index % 4,
    at: (120 + index * 227) % LANE_LENGTH,
    speed: 60,
  }));
  const landed = STORY_BARRIERS.map(() => false);
  const actors = createActors(isStill);
  const trial = createTrial();
  const HOME_COUNT = 6;
  const homeBounce = BUILDINGS.map(() => 0);

  const burst = (at: Vector3, count: number, colors: readonly string[], fall = 60) => {
    if (!isStill) bits.burst({ at, count, colors, spread: 16, up: 26, fall }, clock);
  };

  actors.add(
    library.group,
    [104, 72, 96],
    4.2,
    (share, hover) => {
      const swing = Math.min(1, share * 7) * Math.min(1, (1 - share) * 6);
      library.openDoors(
        Math.max(share > 0 ? swing : 0, hover * 0.35, stageProgress(progress, 4) > 0.9 ? 0.9 : 0),
      );
      books.fly(clamp(share * 1.08));
    },
    {
      onPoke: () =>
        burst(
          new Vector3(LIBRARY_DOOR.x, LIBRARY_DOOR.y, LIBRARY_DOOR.z),
          16,
          ["#fff6e2", "#ffd27d"],
          9,
        ),
    },
  );
  let puff = 0;
  actors.add(house, [60, 60, 62], 1.6, (share, hover) => {
    house.scale.set(
      1 + wobble(share, 2) * 0.05,
      (1 - wobble(share, 2) * 0.09 + hover * 0.02) * introOf(6),
      1 + wobble(share, 2) * 0.05,
    );
    puff = share > 0 ? Math.sin(share * Math.PI) * 0.9 : 0;
  });
  homes.groups.forEach((group, index) => {
    const { width: w, height: h, depth } = BUILDINGS[index]!;
    actors.add(
      group,
      [w, h + 8, depth],
      1.7,
      (share, hover) => {
        homeBounce[index] = share;
        const squash = wobble(share, 2.5) * 0.045;
        group.scale.set(
          1 + squash,
          (1 - squash * 1.4 + hover * 0.015) * introOf(index % HOME_COUNT),
          1 + squash,
        );
      },
      { isInTurn: index === 2 },
    );
  });
  trees.forEach(({ group, crown, height: tall }, index) => {
    actors.add(
      group,
      [32, 46, 32],
      1.3,
      (share, hover) => {
        const breeze = Math.sin(clock * 1.1 + index * 1.7) * 0.028;
        crown.rotation.set(
          breeze + wobble(share, 4) * 0.2,
          0,
          breeze * 0.8 + wobble(share, 5) * 0.16,
        );
        crown.scale.setScalar(1 + hover * 0.05 + Math.abs(wobble(share, 3)) * 0.06);
      },
      {
        isInTurn: index === 0,
        onPoke: () => burst(group.position.clone().setY(tall * 0.7), 26, LEAF_BITS, 7),
      },
    );
  });
  let splash = 0;
  actors.add(fountain.group, [42, 26, 42], 2.4, (share, hover) => {
    splash = Math.sin(share * Math.PI) * 34 + hover * 5;
  });
  markers.forEach(({ group }, index) => {
    actors.add(
      group,
      index < 2 ? [28, 24, 14] : [42, 13, 34],
      1.2,
      (share) => {
        const body = group.children.filter((child) => child.visible);
        body.forEach((child) => child.rotation.set(wobble(share, 4) * 0.3, 0, 0));
      },
      { isInTurn: index === 0 },
    );
  });
  cars.forEach(({ group, flash }, index) => {
    actors.add(
      group,
      [18, 18, 40],
      0.9,
      (share, hover) => {
        const hop = Math.abs(Math.sin(share * Math.PI * 2)) * (1 - share);
        group.children.forEach((child) => {
          if (child.visible)
            child.position.y = hop * 9 + (child === group.children.at(-2) ? 0.5 : 0);
        });
        flash(Math.max(hover * 0.4, Math.sin(share * Math.PI * 5) > 0 && share > 0 ? 1 : 0));
      },
      { isInTurn: index === 0 },
    );
  });
  let greeting = 0;
  actors.add(rider.group, [16, 32, 20], 2.2, (share) => {
    greeting = share;
  });

  /** Buildings come up out of the ground one after another when the street is first seen. */
  function introOf(order: number): number {
    if (intro >= INTRO_S) return 1;
    return Math.max(0.001, snap(clamp((intro - order * 0.16) / 0.95)));
  }

  function playBarriers(): void {
    const { length } = STORY_BARRIERS;
    STORY_BARRIERS.forEach((_, index) => {
      const landing = turn(stageProgress(progress, 0), index, length);
      const mending = turn(stageProgress(progress, 3), index, length);
      const { group, lamps: flashers } = markers[index]!;
      const lifted = clamp(mending / 0.3);
      group.visible = landing > 0 && lifted < 1;
      group.position.y = drop(landing) * FALL_HEIGHT + lifted ** 2 * 60;
      group.scale.setScalar(Math.max(0.001, 1.15 * (1 - lifted ** 3)));
      flashers.forEach(({ material }, side) => {
        const isOn = Math.sin(clock * 5.5 + side * Math.PI + index) > 0;
        material.emissiveIntensity = isAlive ? (isOn ? 3.4 : 0.15) : 1.6;
      });
      const isDown = landing > 0.55;
      if (isDown && !landed[index]) burst(group.position.clone().setY(2), 14, DUST);
      landed[index] = isDown;
      const built = clamp((mending - 0.25) / 0.45);
      if (index === 2) slab.mend(clamp((mending - 0.1) / 0.9));
      else {
        lowerCorner(index, built);
        const panel = domes[index]!;
        const set = clamp((mending - 0.62) / 0.38);
        panel.visible = set > 0;
        panel.scale.setScalar(Math.max(0.001, snap(set)));
        curbs[index]!.visible = landing > 0.55 && mending < 0.2;
      }
    });
  }

  const lowered = [-1, -1];
  function lowerCorner(index: number, share: number): void {
    if (lowered[index] === share) return;
    lowered[index] = share;
    const eased = share * share * (3 - 2 * share);
    (index ? corners.far : corners.near).lower(eased);
  }

  function playTrip(seconds: number): void {
    const opened = stageProgress(progress, 4);
    const goal = goalAt(progress);
    const before = riderShare;
    riderShare = isStill ? goal : riderShare + (goal - riderShare) * (1 - Math.exp(-seconds * 7));
    const TRIP_LENGTH = 508;
    rolled += (riderShare - before) * TRIP_LENGTH;
    const isMoving = Math.abs(riderShare - before) * TRIP_LENGTH > seconds * 3;
    const pose = poseAt(riderShare);
    rider.group.position.set(pose.x, pose.height, pose.y);
    rider.group.rotation.set(pose.pitch, pose.heading, 0, "YXZ");
    rider.roll(rolled, isMoving);
    rider.wave(greeting);
    blockedLine.draw(walkedAt(progress), 1 - clamp(opened * 3));
    openLine.draw(opened, 1);
    lamps.forEach(({ at, shine }) => shine(fixed?.isEvening ? 1 : clamp((opened - at) * 14)));
  }

  /** Cars wait for the traveller, as well as for each other and for red. */
  function signals(): Signals {
    const usual = signalsAt(clock);
    const mended = stageProgress(progress, 3);
    const isOut = mended > 0.4 && riderShare < 0.97;
    const corner = LEG_STARTS[1]!;
    return {
      x: usual.x && !(isOut && riderShare < corner),
      y: usual.y && !(isOut && riderShare > corner * 0.4),
    };
  }

  function driveCars(seconds: number): void {
    const isGreen = signals();
    signal.show(isGreen);
    traffic = advance(traffic, isGreen, seconds);
    traffic.forEach((car, index) => {
      const { x, y } = placeOf(car);
      const { group } = cars[index]!;
      group.position.set(x, -4, y);
      group.rotation.y = headingOf(car.lane);
    });
  }

  const spotAt = new Vector3();
  const sizes = new Map<HTMLElement, { readonly half: number; readonly height: number }>();
  const PRICE_TAGS = STORY_BARRIERS.map(({ id, x, y }) => ({
    id,
    x,
    z: y,
    y: id === "slab" ? 24 : 34,
  }));
  /** Asking for a size makes the browser lay out the page, so each tag is measured only once. */
  function sizeOf(label: HTMLElement) {
    const known = sizes.get(label);
    if (known) return known;
    const size = { half: label.offsetWidth / 2, height: label.offsetHeight };
    // Before the street is shown, a tag has no size yet.
    if (size.height) sizes.set(label, size);
    return size;
  }
  function placeLabel(id: LabelId, x: number, y: number, z: number, size: number): void {
    const label = labels[id];
    if (!label) return;
    spotAt.set(x, y, z).project(view.camera);
    const [left, top] = [((spotAt.x + 1) / 2) * width, ((1 - spotAt.y) / 2) * height];
    const { half, height: tall } = sizeOf(label);
    const isInside = left > half && left < width - half && top > tall;
    label.style.transform = `translate(${left.toFixed(1)}px, ${top.toFixed(1)}px) translate(-50%, -100%) scale(${size.toFixed(3)})`;
    label.style.opacity = size > 0.01 && isInside ? "1" : "0";
  }
  function placeLabels(): void {
    const named = introOf(8);
    placeLabel("home", 116, 84, 400, named);
    placeLabel("library", 444, 86, 120, named);
    PRICE_TAGS.forEach(({ id, x, y, z }, index) => {
      const shown = snap(turn(stageProgress(progress, 2), index, PRICE_TAGS.length));
      const gone = clamp(turn(stageProgress(progress, 3), index, PRICE_TAGS.length) / 0.25);
      placeLabel(id, x, y, z, Math.max(0, shown) * (1 - gone));
    });
  }

  function draw(seconds: number): void {
    playBarriers();
    playTrip(seconds);
    // Even on a paused street, cars clear the crossings for the traveller.
    const isCrossing = stageProgress(progress, 3) > 0 && riderShare < 0.97;
    driveCars(isAlive || isCrossing ? seconds : 0);
    actors.play(seconds);
    const lit = stageProgress(progress, 5);
    // Evening turns to night as the story goes on, so the lamps and windows shine at the end.
    const night = MathUtils.smoothstep(progress * 6, 2.8, 4.9);
    stage.fall(fixed?.isEvening ? Math.max(EVENING, night) : night);
    homes.light((home, pane) => {
      if (fixed?.isEvening) {
        return eveningWindow(home, pane, (progress - fixed.from) / (fixed.to - fixed.from));
      }
      const person = personAt(home, pane);
      return person < 0 ? 0 : clamp(turn(lit, person, STORY_PEOPLE) * 2);
    }, homeBounce);
    fountain.flow(clock, 9 + splash);
    smoke.drift(clock, puff);
    bits.move(clock);
    view.update(progress, isStill ? 10 : seconds);
    renderer.render(scene, view.camera);
    placeLabels();
  }

  function step(seconds: number): void {
    // Clicks and falling bits need the clock even while the street stands still.
    clock += seconds;
    intro += seconds;
    if (fixed) {
      const played = clamp((intro - PASSAGE.after) / PASSAGE.length);
      wanted = MathUtils.lerp(fixed.from, fixed.to, MathUtils.smoothstep(played, 0, 1));
    }
    progress += (wanted - progress) * (1 - Math.exp(-seconds * 8));
    draw(seconds);
  }

  function judge(elapsed: number): void {
    if (!trial.isTooSlow(elapsed) || !isAlive) return;
    // Too slow here: keep the story and the clicks, and let the street itself stand still.
    isAlive = false;
    stage.simplify(width, height);
    // A new size clears the canvas, and this may have been the last frame.
    draw(0);
    onSettled();
  }

  function tick(now: number): void {
    frame = 0;
    if (!isSeen) return;
    const elapsed = last === null ? 16 : now - last;
    last = now;
    step(Math.min(elapsed / 1000, LONGEST_STEP_S));
    judge(elapsed);
    if (isAlive || now < awakeUntil || actors.isPlaying()) run();
    else last = null;
  }
  function run(): void {
    if (!frame) frame = requestAnimationFrame(tick);
  }
  /** Draws whatever has changed: at once with reduced motion, otherwise over the next moments. */
  function wake(): void {
    if (!isSeen) return;
    if (isStill) {
      progress = wanted;
      draw(0);
      return;
    }
    awakeUntil = performance.now() + SETTLE_S * 1000;
    run();
  }

  return {
    resize() {
      width = canvas.clientWidth || 1;
      height = canvas.clientHeight || 1;
      sizes.clear();
      stage.resize(width, height);
      view.resize(width, height);
      if (isStill) wake();
      else draw(0);
    },
    setProgress(value) {
      if (value !== wanted) view.release();
      wanted = value;
      wake();
    },
    setAlive(willLive) {
      isAlive = willLive && !isStill;
      trial.reset();
      wake();
    },
    setSeen(willBeSeen) {
      isSeen = willBeSeen;
      last = null;
      trial.reset();
      if (isSeen) wake();
    },
    swing(angle, elevation) {
      view.swing(angle, elevation);
      wake();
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
    pokeNext() {
      if (actors.pokeNext()) wake();
    },
    dispose() {
      isSeen = false;
      cancelAnimationFrame(frame);
      stage.dispose();
      spot.dispose();
    },
  };
}
