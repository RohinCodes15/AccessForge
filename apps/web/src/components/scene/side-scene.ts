import { Fog, MathUtils, PerspectiveCamera, Vector3 } from "three";
import { clamp, snap } from "@/components/home/block-story";
import {
  CLINIC_X,
  HOME_X,
  LEVEL,
  pan,
  pose,
  RIDE_ENDS,
  STREETS,
  WORLD,
} from "@/components/home/street-ride";
import { CURB } from "@/components/home/story-path";
import { STAGE_COLORS } from "@/lib/stage-colors";
import { createActors, wobble } from "./actors";
import {
  buildClinic,
  buildSideGround,
  buildTruck,
  CLINIC_AT,
  CORNER_SIZE,
  CROSSINGS,
  isSideStreet,
  RIDE_BLOCKS,
  SCALE,
  SIDE_RAMPS,
  SIDEWALK,
  SIGN_AT,
  TRIP_BLOCKS,
} from "./side-models";
import { buildAmbulance, buildFarSide, buildRanking } from "./side-story";
import { breathe, createStage, softSpot } from "./stage";
import { createTrial } from "./trial";
import { buildLamp, buildTree } from "./street-greenery";
import { buildCorner, buildRibbon } from "./street-ground";
import { buildHomes, buildHouse } from "./street-homes";
import { assemble, box, createFinishes } from "./street-kit";
import { buildBits, buildRider } from "./street-movers";
import { barricade, buildDomes, stripedBoard } from "./street-repairs";

// One street seen from the side, with someone rolling along it. In a "ride" two missing ramps
// cross the way to a clinic; in a "trip" it runs unbroken between two landmarks; a "story" shows the
// second crossing of the ride, and how the planner picks and repairs it. Nothing here
// moves for longer than it takes to answer: there is no traffic, so nothing needs a pause button.

type Lit = {
  readonly start: boolean;
  readonly end: boolean;
  /** How many of the lamps are on, from the start of the street. */
  readonly lamps: number;
};
export type SideScene = {
  readonly resize: () => void;
  readonly setSeen: (isSeen: boolean) => void;
  /** Puts the traveller at x, in units of the flat drawing, with the jolt of a sudden stop. */
  readonly setRide: (x: number, bump: number) => void;
  /** How many corners, in route order, have their ramp. */
  readonly setFixed: (fixed: number) => void;
  /** Sends the traveller to a share of the way, or takes them off the street with null. */
  readonly setTrip: (share: number | null, lit: Lit) => void;
  /** Plays one part of the story, whichever part came before it. */
  readonly setStory: (step: number) => void;
  /** Leans the view with the pointer, each way from -1 to 1. */
  readonly lean: (x: number, y: number) => void;
  readonly point: (x: number, y: number) => boolean;
  readonly leave: () => void;
  readonly poke: (x: number, y: number) => void;
  readonly dispose: () => void;
};
type Options = {
  readonly kind: "ride" | "trip" | "story";
  readonly isStill: boolean;
  readonly onSettled: () => void;
  /** Kept over the round sign of the building at the end. */
  readonly badge?: HTMLElement | null;
};

const FIELD_OF_VIEW = 24;
/** How much of the street, top to bottom, is in the picture. */
const TALL = 114;
const LOOK_AT_Y = 27;
const VIEW = { angle: 0.15, elevation: 0.2 } as const;
const LEAN = { across: 0.2, down: 0.07 } as const;
const LONGEST_STEP_S = 0.05;
const SETTLE_S = 1.4;
/** The crew's visit: when it arrives, leaves the corner and is gone, as shares of its length. */
const VISIT = { length: 3, arrives: 0.2, leaves: 0.4, comesFrom: 900, goesTo: -1360 } as const;
const MEND_S = 1.3;
const LAMP_XS = [356, 700, 846, 1158, 1424] as const;
const TRIP_LAMP_XS = [380, 560, 740, 920, 1080] as const;
/** Where each tree stands along the street and behind it, and its size. */
const RIDE_TREES = [
  [9, -16, 0.62],
  [97, -16, 0.6],
  [262, -16, 0.6],
  [345, -16, 0.72],
] as const;
/** The unbroken street runs past a park. */
const TRIP_TREES = [
  [2, -16, 0.6],
  [352, -16, 0.66],
  [98, -46, 0.9],
  [124, -84, 1.25],
  [152, -40, 0.8],
  [182, -92, 1.3],
  [206, -50, 0.95],
  [236, -80, 1.2],
  [250, -38, 0.75],
] as const;
/** The first and last place of the traveller on an unbroken street. */
const TRIP_ENDS = { from: 250, to: 1262 } as const;
/** Where the story starts, and what of the street it shows. Its last part is the repair. */
const STORY = { from: 740, middle: 257, across: 212, blocked: 1, ranked: 2, repaired: 3 } as const;
/** How the camera rises to look across the neighbourhood. */
const RISE = { elevation: 0.36, farther: 1.85, back: -34, speed: 2.4 } as const;
const ROLL_PER_S = 210;
const BUMP_S = 0.7;
const REACH = 60;
const DUST = ["#c9d3d1", "#8fa3a6", "#e9eeec"] as const;
const PARTY = ["#5ce6a1", "#ffd58a", "#ff8b78", "#ffffff"] as const;
const LEAF_BITS = ["#57b384", "#74c08a", "#3f9a73", "#ffb93b"] as const;

/** A number from 0 to 1 that always belongs to the same window. */
const chance = (building: number, pane: number) => {
  const value = Math.sin(building * 97.3 + pane * 13.7) * 43758.5;
  return value - Math.floor(value);
};

export async function createSideScene(
  canvas: HTMLCanvasElement,
  { kind, isStill, onSettled, badge }: Options,
): Promise<SideScene> {
  const isStory = kind === "story";
  // The story happens on the street of the ride.
  const isRide = kind !== "trip";
  const stage = await createStage(canvas, { x: isStory ? 220 : 170, z: 0 });
  const { renderer, scene } = stage;
  const fog = new Fog("#264c4d", 330, 860);
  scene.fog = fog;
  const camera = new PerspectiveCamera(FIELD_OF_VIEW, 1, 20, 3000);
  const finishes = createFinishes();
  const spot = softSpot();
  await breathe();
  const blocks = isRide ? RIDE_BLOCKS : TRIP_BLOCKS;
  const homes = buildHomes(finishes, blocks);
  await breathe();
  const house = buildHouse(finishes);
  house.position.set(42, 0, -74);
  house.rotation.y = -Math.PI / 2;
  house.visible = isRide;
  await breathe();
  const clinic = buildClinic(finishes, isStory ? "Hospital" : isRide ? "Clinic" : null);
  const trees = (isRide ? RIDE_TREES : TRIP_TREES).map(([x, z, size], index) => {
    const tree = buildTree(finishes, index + 2, size);
    tree.group.position.set(x, 0, z);
    return tree;
  });
  await breathe();
  const lampXs = isRide ? LAMP_XS : TRIP_LAMP_XS;
  const lamps = lampXs.map((x) => {
    const lamp = buildLamp(finishes, spot);
    lamp.group.position.set(x * SCALE, 0, SIDEWALK.back + 4);
    lamp.group.rotation.y = -Math.PI / 2;
    return lamp;
  });
  const rider = buildRider(finishes);
  const bits = buildBits();
  scene.add(
    buildSideGround(finishes, isRide),
    ...homes.groups,
    house,
    clinic.group,
    ...trees.map(({ group }) => group),
    ...lamps.map(({ group }) => group),
    rider.group,
    bits.mesh,
  );
  await breathe();
  const corners = isRide ? buildSideCorners() : [];
  const truck = isRide ? buildTruck(finishes) : null;
  if (truck) scene.add(truck.group);
  const ranking = isStory ? buildRanking(finishes) : null;
  const ambulance = isStory ? buildAmbulance(finishes) : null;
  if (ranking && ambulance) {
    ambulance.group.position.set(322, -CURB, 77);
    scene.add(ranking.group, ambulance.group, buildFarSide(finishes));
  }
  const setsOffAt = isStory ? STORY.from : HOME_X;
  const ribbons = isRide
    ? RIDE_ENDS.map((end, fixed) =>
        buildRibbon(fixed === STREETS.length ? STAGE_COLORS.route : STAGE_COLORS.error, (share) => {
          const x = setsOffAt + (end - setsOffAt) * share;
          return { x: x * SCALE, y: 0, height: heightOf(x, fixed), heading: Math.PI / 2 };
        }),
      )
    : [];
  ribbons.forEach(({ group }) => scene.add(group));
  await breathe();
  await stage.prepare(camera);

  let clock = 0;
  let fixed = isStory ? 1 : 0;
  let x: number = setsOffAt;
  let bump = 0;
  let drawnX: number = setsOffAt;
  let trip: { share: number | null; lit: Lit } = {
    share: null,
    lit: { start: false, end: false, lamps: 0 },
  };
  let visit: { readonly corner: number; since: number } | null = null;
  let isSeen = true;
  let frame = 0;
  let last: number | null = null;
  let awakeUntil = 0;
  let width = 1;
  let height = 1;
  let greeting = 0;
  const story = { step: 0, since: 0, stoppedAt: -Infinity, rise: 0, isRanking: false };
  const mended = corners.map((_, index) => Number(index < fixed));
  corners.slice(0, fixed).forEach(({ near }) => near.lower(1));
  const lampLight = lamps.map(() => 0);
  const lit = { start: 0, end: 0 };
  const lean = { x: 0, y: 0, atX: 0, atY: 0 };
  const bounce = blocks.map(() => 0);
  const answers = { doors: 0, spin: 0 };
  const actors = createActors(isStill);
  const trial = createTrial();
  stage.fall(isRide ? 0.62 : 0.5);

  function heightOf(at: number, ramps: number): number {
    return (LEVEL.sidewalk - pose(at, ramps).y) * SCALE;
  }

  /** The corners of each crossing: two that can sink, and two that are ramps already. */
  function buildSideCorners() {
    const boards = stripedBoard();
    return CROSSINGS.map(({ from, to }, index) => {
      const ramps = SIDE_RAMPS[index]!;
      const square = { top: -CORNER_SIZE / 2 - 4, size: CORNER_SIZE };
      const near = buildCorner(
        { ...square, left: from - CORNER_SIZE },
        [ramps.near],
        finishes.paving,
        isSideStreet,
      );
      const far = buildCorner({ ...square, left: to }, [ramps.far], finishes.paving, isSideStreet);
      near.lower(0);
      far.lower(1);
      const panel = buildDomes(finishes, ramps.near);
      const marker = barricade(finishes, boards);
      marker.group.rotation.y = Math.PI / 2;
      const glow = assemble(
        [box([2.4, 0.5, 30], [from - 1.3, 0, 0], "#ff8b78", { finish: "glow" })],
        finishes,
      );
      // What is left of the sidewalk in front of and behind the squares.
      const rest = assemble(
        [from - CORNER_SIZE / 2, to + CORNER_SIZE / 2].flatMap((middle) => [
          box([CORNER_SIZE, CURB, 8], [middle, -CURB, 18], "#6f8589", { finish: "paving" }),
          box([CORNER_SIZE, CURB + 0.2, 3], [middle, -CURB, 20.6], "#a3b3b3"),
        ]),
        finishes,
      );
      scene.add(near.mesh, far.mesh, panel, marker.group, glow, rest);
      return { near, panel, marker, glow, at: from };
    });
  }

  const burst = (at: Vector3, count: number, colors: readonly string[], fall = 60) => {
    if (!isStill) bits.burst({ at, count, colors, spread: 14, up: 24, fall }, clock);
  };
  if (isRide)
    actors.add(house, [60, 58, 62], 1.6, (share, hover) => {
      const squash = wobble(share, 2) * 0.06;
      house.scale.set(1 + squash, 1 - squash * 1.5 + hover * 0.02, 1 + squash);
    });
  homes.groups.forEach((group, index) => {
    const { width: w, height: h, depth } = blocks[index]!;
    actors.add(group, [w, h + 8, depth], 1.7, (share, hover) => {
      bounce[index] = share;
      const squash = wobble(share, 2.5) * 0.04;
      group.scale.set(1 + squash, 1 - squash * 1.4 + hover * 0.012, 1 + squash);
    });
  });
  // The clinic's group stands at the origin, so its box goes on one of its own parts.
  const lobby = new Vector3(CLINIC_AT, 0, SIDEWALK.back - 26);
  const clinicBox = assemble([box([1, 1, 1], [0, 0, 0], "#ffffff")], finishes);
  clinicBox.position.copy(lobby);
  clinicBox.children[0]!.visible = false;
  scene.add(clinicBox);
  actors.add(clinicBox, [70, 74, 62], 2.6, (share, hover) => {
    answers.doors = Math.max(hover * 0.5, Math.min(1, share * 6, (1 - share) * 5));
    answers.spin = MathUtils.smootherstep(share, 0, 0.7);
  });
  trees.forEach(({ group, crown, height: tall }) => {
    actors.add(
      group,
      [34, 48, 34],
      1.3,
      (share, hover) => {
        crown.rotation.set(wobble(share, 4) * 0.2, 0, wobble(share, 5) * 0.16);
        crown.scale.setScalar(1 + hover * 0.05 + Math.abs(wobble(share, 3)) * 0.06);
      },
      { onPoke: () => burst(group.position.clone().setY(tall * 0.7), 24, LEAF_BITS, 7) },
    );
  });
  corners.forEach(({ marker }) => {
    actors.add(marker.group, [28, 24, 14], 1.2, (share) => {
      marker.group.children.forEach((child) => child.rotation.set(wobble(share, 4) * 0.3, 0, 0));
    });
  });
  if (ambulance)
    actors.add(ambulance.group, [36, 22, 18], 2.4, (share, hover) => {
      ambulance.flash(share || hover * 0.02);
      ambulance.group.rotation.x = wobble(share, 6) * 0.05;
    });
  actors.add(rider.group, [16, 32, 20], 2.2, (share) => {
    greeting = share;
  });

  function playCorners(seconds: number): void {
    corners.forEach(({ near, panel, marker, glow, at }, index) => {
      const goal = index < fixed ? 1 : 0;
      const before = mended[index]!;
      const step = isStill ? 1 : seconds / MEND_S;
      const now = before + MathUtils.clamp(goal - before, -step * 1.6, step);
      mended[index] = now;
      const lifted = clamp(now / 0.35);
      marker.group.visible = lifted < 1;
      marker.group.position.set(at + 7.5, -CURB + lifted ** 2 * 70, 0);
      marker.group.scale.setScalar(Math.max(0.001, 1.1 * (1 - lifted ** 3)));
      marker.lamps.forEach(({ material }, side) => {
        const isOn = Math.sin(clock * 5.5 + side * Math.PI + index) > 0;
        material.emissiveIntensity = frame && isOn ? 3.4 : 1.4;
      });
      glow.visible = now < 0.3;
      if (now !== before) {
        const sunk = clamp((now - 0.35) / 0.4);
        near.lower(sunk * sunk * (3 - 2 * sunk));
      }
      if (before < 0.5 && now >= 0.5) burst(new Vector3(at - 8, 0, 0), 18, DUST);
      const set = clamp((now - 0.72) / 0.28);
      panel.visible = set > 0;
      panel.scale.setScalar(Math.max(0.001, snap(set)));
    });
  }

  function playTruck(): void {
    if (!truck) return;
    const played = visit ? (clock - visit.since) / VISIT.length : 1;
    truck.group.visible = played < 1;
    if (!visit || played >= 1) return;
    const stop = STREETS[visit.corner]!.from + 130;
    const { arrives, leaves, comesFrom, goesTo } = VISIT;
    const coming = 1 - (1 - clamp(played / arrives)) ** 2;
    const going = clamp((played - leaves) / (1 - leaves)) ** 2;
    const place = stop + comesFrom * (1 - coming) + goesTo * going;
    truck.group.position.set(place * SCALE, -CURB, 42);
    truck.work(clock);
  }

  const tripGoal = () => MathUtils.lerp(TRIP_ENDS.from, TRIP_ENDS.to, trip.share ?? 0);
  /** On the way between two choices of a trip. A ride is moved from outside. */
  const isOnTheWay = () => !isRide && trip.share !== null && Math.abs(tripGoal() - x) > 1;

  const storyGoal = () =>
    story.step === 0 ? STORY.from : RIDE_ENDS[story.step === STORY.repaired ? 2 : 1]!;
  const isTelling = () =>
    isStory &&
    (Math.abs(storyGoal() - x) > 0.5 ||
      Math.abs(Number(story.step === STORY.ranked) - story.rise) > 0.003 ||
      clock - story.stoppedAt < BUMP_S ||
      story.isRanking);

  /** Rolls the rider to where this part of the story ends, and lifts the camera for the ranking. */
  function playStory(seconds: number): void {
    if (!isStory) return;
    const isRanked = story.step === STORY.ranked;
    const ease = isStill ? 1 : 1 - Math.exp(-seconds * RISE.speed);
    story.rise += (Number(isRanked) - story.rise) * ease;
    const goal = storyGoal();
    // The crew finishes the ramp before the rider sets off.
    const canRoll = story.step !== STORY.repaired || mended[1]! >= 1;
    if (isStill) x = goal;
    else if (x < goal && canRoll) {
      const speed = ROLL_PER_S * MathUtils.clamp((goal - x) / 70, 0.12, 1);
      x = Math.min(goal, x + speed * seconds);
      if (x === goal && story.step === STORY.blocked) story.stoppedAt = clock;
      if (x === goal && story.step === STORY.repaired)
        burst(new Vector3(CLINIC_AT, 34, SIDEWALK.back + 14), 70, PARTY, 34);
    }
    bump = wobble(clamp((clock - story.stoppedAt) / BUMP_S), 2) * 1.2;
    story.isRanking =
      ranking?.play(
        isStill ? 9 : seconds,
        isStill ? 9 : clock - story.since,
        isRanked,
        VIEW.angle,
      ) ?? false;
  }

  function playTrip(seconds: number): void {
    if (!isRide) {
      rider.group.visible = trip.share !== null;
      const goal = tripGoal();
      const step = isStill ? Infinity : seconds * 620;
      x += MathUtils.clamp(goal - x, -step, step) * (isStill ? 1 : 0.9);
    }
    const at = x + bump * 7;
    const { tilt } = pose(at, isRide ? fixed : 0);
    const isMoving = Math.abs(x - drawnX) > 0.2;
    drawnX = x;
    rider.group.position.set(at * SCALE, isRide ? heightOf(at, fixed) : 0, 0);
    rider.group.rotation.set(
      MathUtils.degToRad((isRide ? tilt : 0) + bump * 5),
      Math.PI / 2,
      0,
      "YXZ",
    );
    rider.roll(at * SCALE, isMoving);
    rider.wave(greeting);
    ribbons.forEach(({ draw }, index) => {
      const end = RIDE_ENDS[index]!;
      draw(index === fixed ? clamp((x - setsOffAt) / (end - setsOffAt)) : 0, 1);
    });
  }

  function light(seconds: number): void {
    const ease = isStill ? 1 : 1 - Math.exp(-seconds * 7);
    const reached = (at: number) => clamp((x - at + REACH) / REACH);
    lamps.forEach(({ shine }, index) => {
      const goal = isRide ? reached(lampXs[index]!) : Number(index < trip.lit.lamps);
      lampLight[index]! += (goal - lampLight[index]!) * ease;
      shine(lampLight[index]!);
    });
    lit.start += (Number(isRide || trip.lit.start) - lit.start) * ease;
    lit.end += ((isRide ? reached(1226) : Number(trip.lit.end)) - lit.end) * ease;
    homes.light((building, pane) => {
      const { x: left, width: w, y } = blocks[building]!;
      // The city behind is always half awake; the street itself lights up with the trip.
      // Once the way is open, more of it has somewhere to go.
      const awake = isStory ? 0.28 + 0.4 * reached(CLINIC_X - 30) : 0.28;
      if (y < -150) return chance(building, pane) > 1 - awake ? 0.8 : 0;
      if (chance(building, pane) < 0.35) return 0;
      if (!isRide) return building === 0 ? lit.start : 0;
      return reached((left + w / 2) / SCALE);
    }, bounce);
    const hasArrived = isRide
      ? clamp((x - CLINIC_X + 90) / 90)
      : clamp((trip.share ?? 0) - 0.99) * 100;
    clinic.play(lit.end, Math.max(answers.doors, hasArrived), answers.spin);
  }

  function look(seconds: number): void {
    const follow = isStill ? 1 : 1 - Math.exp(-seconds * 7);
    lean.atX += (lean.x - lean.atX) * follow;
    lean.atY += (lean.y - lean.atY) * follow;
    // On a wide, low picture the street is shown a little larger, on a narrow one a little smaller.
    // The story keeps both the corner and the hospital in the picture, however narrow it is.
    const tall = isStory
      ? Math.max(TALL, STORY.across / camera.aspect) * MathUtils.lerp(1, RISE.farther, story.rise)
      : TALL * MathUtils.clamp(1.5 / camera.aspect, isRide ? 1 : 0.82, 1.18);
    const [across, whole] = [tall * camera.aspect, WORLD.width * SCALE];
    const beside = across >= whole ? whole / 2 : pan(x * SCALE, across, whole) + across / 2;
    const middle = isStory ? STORY.middle + RISE.back * story.rise : beside;
    const angle = VIEW.angle + lean.atX * LEAN.across;
    const elevation = VIEW.elevation + lean.atY * LEAN.down + RISE.elevation * story.rise;
    const distance = tall / 2 / Math.tan(MathUtils.degToRad(FIELD_OF_VIEW / 2));
    // The haze stays behind the street, however far back a narrow picture makes the camera stand.
    if (isStory) Object.assign(fog, { near: distance + 110, far: distance + 880 });
    camera.position.set(
      middle + Math.sin(angle) * Math.cos(elevation) * distance,
      LOOK_AT_Y + Math.sin(elevation) * distance,
      Math.cos(angle) * Math.cos(elevation) * distance,
    );
    camera.lookAt(middle, LOOK_AT_Y, 0);
    camera.updateMatrixWorld();
  }

  const spotAt = new Vector3();
  function placeBadge(): void {
    if (!badge) return;
    spotAt.set(SIGN_AT.x, SIGN_AT.y, SIGN_AT.z).project(camera);
    const [left, top] = [((spotAt.x + 1) / 2) * width, ((1 - spotAt.y) / 2) * height];
    badge.style.transform = `translate(${left.toFixed(1)}px, ${top.toFixed(1)}px) translate(-50%, -50%)`;
  }

  function draw(seconds: number): void {
    playCorners(seconds);
    playTruck();
    playStory(seconds);
    playTrip(seconds);
    actors.play(seconds);
    light(seconds);
    bits.move(clock);
    look(seconds);
    renderer.render(scene, camera);
    placeBadge();
  }

  function tick(now: number): void {
    frame = 0;
    if (!isSeen) return;
    const elapsed = last === null ? 16 : now - last;
    last = now;
    const seconds = Math.min(elapsed / 1000, LONGEST_STEP_S);
    clock += seconds;
    const isMoving = Boolean(truck?.group.visible) || isOnTheWay() || isTelling();
    const isBusy = now < awakeUntil || actors.isPlaying() || isMoving;
    if (isBusy) frame = requestAnimationFrame(tick);
    else last = null;
    draw(seconds);
    if (trial.isTooSlow(elapsed)) {
      stage.simplify(width, height);
      // A new size clears the canvas, and this may have been the last frame.
      draw(0);
      onSettled();
    }
  }
  /** Draws whatever has changed: at once with reduced motion, otherwise over the next moments. */
  function wake(): void {
    if (!isSeen) return;
    if (isStill) return draw(0);
    awakeUntil = performance.now() + SETTLE_S * 1000;
    if (!frame) frame = requestAnimationFrame(tick);
  }
  /** Sends the crew to a corner, or takes a ramp away again. */
  function repair(next: number): void {
    if (next > fixed && !isStill) visit = { corner: next - 1, since: clock };
    fixed = next;
    wake();
  }

  return {
    resize() {
      width = canvas.clientWidth || 1;
      height = canvas.clientHeight || 1;
      stage.resize(width, height);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      draw(0);
    },
    setSeen(willBeSeen) {
      isSeen = willBeSeen;
      last = null;
      trial.reset();
      if (isSeen) wake();
    },
    setRide(toX, toBump) {
      x = toX;
      bump = toBump;
      wake();
    },
    setFixed: repair,
    setTrip(share, nextLit) {
      if (trip.share === null) x = TRIP_ENDS.from;
      trip = { share, lit: nextLit };
      wake();
    },
    setStory(step) {
      story.step = step;
      story.since = clock;
      // Someone who has already passed the end of this part starts it again.
      if (x > storyGoal()) x = step === STORY.ranked ? storyGoal() : STORY.from;
      else if (step === STORY.blocked && x === storyGoal()) story.stoppedAt = clock;
      repair(step === STORY.repaired ? 2 : 1);
    },
    lean(toX, toY) {
      lean.x = toX;
      lean.y = -toY;
      wake();
    },
    point(toX, toY) {
      const { isOnSomething, hasChanged } = actors.point(camera, toX, toY);
      if (hasChanged) wake();
      return isOnSomething;
    },
    leave() {
      actors.leave();
      lean.x = 0;
      lean.y = 0;
      wake();
    },
    poke(toX, toY) {
      if (actors.poke(camera, toX, toY)) wake();
    },
    dispose() {
      isSeen = false;
      cancelAnimationFrame(frame);
      stage.dispose();
      spot.dispose();
    },
  };
}
