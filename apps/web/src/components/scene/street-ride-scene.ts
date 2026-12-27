import { Fog, Group, MathUtils, PerspectiveCamera, Vector3 } from "three";
import type { Lane } from "@/components/routing/trip-lane";
import { wobble } from "./actors";
import { heightAt, rideEnd, rideView, stoppedBy } from "./ride-plan";
import { breathe, createStage, softSpot } from "./stage";
import { createFinishes } from "./street-kit";
import { buildBits, buildRider } from "./street-movers";
import { buildRideStreet, type RideStreet } from "./street-ride";
import { buildWalker } from "./street-walker";
import { createTrial } from "./trial";

// A trip seen from just behind the person who makes it. They roll down the street until something
// stops them, or to the door at the end. The street moves past them, so the light and its shadows
// stay where they are. Drawn only while something moves.

export type RideScene = {
  readonly resize: () => void;
  readonly setSeen: (isSeen: boolean) => void;
  readonly dispose: () => void;
  /**
   * Rides one of the lanes. `goesOn` carries on from where the traveler was stopped, once the
   * repairs are in, when both lanes run past the same barriers. Otherwise it starts over.
   */
  readonly ride: (lane: number, goesOn: boolean) => void;
  /** Holds the ride where it is, or lets it go on. One that has ended starts over. */
  readonly setPlaying: (isPlaying: boolean) => void;
};
type Options = {
  readonly lanes: readonly Lane[];
  readonly profileId: string;
  readonly isStill: boolean;
  readonly onSettled: () => void;
  /** Whether anything moves, each time that changes. */
  readonly onPlay: (isPlaying: boolean) => void;
};

const NIGHT = 0.4;
const FOG = { color: "#2c5557", near: 330, far: 900 } as const;
const LENS = { fieldOfView: 44, widest: 66, aspect: 1.6, near: 4, far: 1500 } as const;
const LONGEST_STEP_S = 0.05;
/** A long street is taken faster, so that no ride lasts much longer than another. */
const RIDE = { seconds: 6, slowest: 105, fastest: 270, startsIn: 0.5, slowsIn: 78 } as const;
const MEND_S = 1.5;
const LOOK_ROUND_S = 1.1;
const JOLT_S = 0.7;
const DOORS_FROM = 90;
/** How far from the door the camera starts to fall back. */
const FALLS_BACK_FROM = 160;
const DUST = ["#c9d3d1", "#8fa3a6", "#e9eeec"] as const;
const PARTY = ["#5ce6a1", "#ffd58a", "#ff8b78", "#ffffff"] as const;

const signature = ({ marks }: Lane) => marks.map(({ id, type }) => `${id}:${type}`).join("|");

export async function createRideScene(
  canvas: HTMLCanvasElement,
  { lanes, profileId, isStill, onSettled, onPlay }: Options,
): Promise<RideScene> {
  const stage = await createStage(canvas, { x: 0, z: -60 });
  stage.fall(NIGHT);
  stage.scene.fog = new Fog(FOG.color, FOG.near, FOG.far);
  const camera = new PerspectiveCamera(LENS.fieldOfView, 1, LENS.near, LENS.far);
  const finishes = createFinishes();
  const spot = softSpot();
  // Lanes past the same barriers share a street, so a repair can be watched as it happens.
  const streets = new Map<string, RideStreet>();
  for (const lane of lanes) {
    const key = signature(lane);
    if (!streets.has(key)) streets.set(key, await buildRideStreet(finishes, spot, lane.marks));
  }
  const streetOf = (index: number) => streets.get(signature(lanes[index]!))!;
  const bits = buildBits();
  const world = new Group();
  world.add(...[...streets.values()].map(({ group }) => group), bits.mesh);
  const traveler =
    profileId === "wheelchair"
      ? buildRider(finishes)
      : buildWalker(finishes, profileId === "low_vision");
  traveler.group.rotation.order = "YXZ";
  traveler.group.position.x = -2;
  stage.scene.add(world, traveler.group);

  let shown = 0;
  let street = streetOf(0);
  let along = 0;
  let mended: readonly number[] = street.stops.map(() => 0);
  let speed = 0;
  let halted = 0;
  let restedAt = -Infinity;
  let hasArrived = false;
  let [clock, frame, last, width, height] = [0, 0, 0, 1, 1];
  let isSeen = false;
  let isPaused = false;
  const trial = createTrial();

  const goal = () => rideEnd(lanes[shown]!);
  const mendGoal = (index: number) => Number(lanes[shown]!.marks[index]!.kind === "repaired");
  const isMended = () => mended.every((share, index) => share === mendGoal(index));
  const isAtRest = () => along >= goal() && isMended();
  const isBlocked = () => stoppedBy(lanes[shown]!) !== undefined;

  function repair(seconds: number): void {
    const before = mended;
    mended = before.map((share, index) =>
      isStill
        ? mendGoal(index)
        : MathUtils.clamp(mendGoal(index), share - 1, share + seconds / MEND_S),
    );
    mended.forEach((share, index) => {
      if (share === before[index]) return;
      street.mend(index, share);
      const stop = street.stops[index]!;
      if (!isStill && before[index]! < 0.5 && share >= 0.5) burst(stop.along + 10, 0, 26, DUST);
    });
  }
  function burst(at: number, up: number, count: number, colors: readonly string[]): void {
    bits.burst(
      { at: new Vector3(-2, up, -at), count, colors, spread: 18, up: 24, fall: 40 },
      clock,
    );
  }

  function travel(seconds: number): void {
    const end = goal();
    if (isStill) {
      along = end;
      halted = Number(isBlocked());
      return;
    }
    if (isMended() && along < end) {
      const top = MathUtils.clamp(street.length / RIDE.seconds, RIDE.slowest, RIDE.fastest);
      speed = Math.min(top, speed + (top / RIDE.startsIn) * seconds);
      const slowed = speed * MathUtils.clamp((end - along) / RIDE.slowsIn, 0.14, 1);
      along = Math.min(end, along + slowed * seconds);
      if (along === end) {
        [speed, restedAt] = [0, clock];
        hasArrived = lanes[shown]!.end === "arrives";
        if (hasArrived) burst(street.length - 8, 40, 80, PARTY);
      }
    }
    // The camera comes round while the traveler still slows down.
    const isClose = isBlocked() && end - along < RIDE.slowsIn * 0.7;
    halted = MathUtils.clamp(halted + ((isClose ? 1 : -1) * seconds) / LOOK_ROUND_S, 0, 1);
  }

  function draw(): void {
    const isMoving = speed > 0;
    const height = heightAt(along, street.stops, mended);
    const [front, back] = [6, -6].map((step) => heightAt(along + step, street.stops, mended));
    const jolt = isBlocked()
      ? wobble(MathUtils.clamp((clock - restedAt) / JOLT_S, 0, 1), 2) * 1.6
      : 0;
    world.position.z = along;
    traveler.group.position.set(-2, height, jolt);
    traveler.group.rotation.set(Math.atan2(back! - front!, 12) * -1 + jolt * 0.05, Math.PI, 0);
    traveler.roll(along, isMoving);
    street.open(MathUtils.clamp(1 - (street.length - along - 20) / DOORS_FROM, 0, 1));
    const isArriving = lanes[shown]!.end === "arrives";
    const { from, at } = rideView(halted, isArriving ? 1 - (goal() - along) / FALLS_BACK_FROM : 0);
    // The camera rides along on the same ground, a little softened.
    camera.position.set(from[0], from[1] + height * 0.8, from[2]);
    camera.lookAt(at[0], at[1] + height * 0.8, at[2]);
    bits.move(clock);
    stage.renderer.render(stage.scene, camera);
  }

  const SETTLES_S = 2.4;
  function tick(now: number): void {
    frame = 0;
    if (!isSeen || isPaused) return;
    const elapsed = last ? now - last : 16;
    last = now;
    const seconds = Math.min(elapsed / 1000, LONGEST_STEP_S);
    clock += seconds;
    repair(seconds);
    travel(seconds);
    draw();
    if (!isAtRest() || clock - restedAt < SETTLES_S) frame = requestAnimationFrame(tick);
    else {
      last = 0;
      onPlay(false);
    }
    if (trial.isTooSlow(elapsed)) {
      stage.simplify(width, height);
      draw();
      onSettled();
    }
  }
  function wake(): void {
    if (!isSeen || isPaused) return;
    if (isStill) {
      repair(0);
      travel(0);
      return draw();
    }
    if (!frame) frame = requestAnimationFrame(tick);
  }
  function start(lane: number, goesOn: boolean): void {
    const next = streetOf(lane);
    const isSameStreet = next === street && goesOn && lane !== shown && isBlocked();
    shown = lane;
    street = next;
    streets.forEach((each) => (each.group.visible = each === next));
    if (!isSameStreet) {
      along = 0;
      halted = 0;
      mended = next.stops.map((_, index) => mendGoal(index));
      mended.forEach((share, index) => next.mend(index, share));
    }
    [speed, restedAt, hasArrived, isPaused] = [0, -Infinity, false, false];
    onPlay(!isStill);
    wake();
  }

  streets.forEach((each) => (each.group.visible = each === street));
  await breathe();
  await stage.prepare(camera);
  return {
    resize() {
      width = canvas.clientWidth || 1;
      height = canvas.clientHeight || 1;
      stage.resize(width, height);
      camera.aspect = width / height;
      // A narrow picture looks wider up and down, so the street beside the traveler stays in it.
      camera.fov = Math.min(
        LENS.widest,
        LENS.fieldOfView * Math.max(1, LENS.aspect / camera.aspect),
      );
      camera.updateProjectionMatrix();
      draw();
    },
    setSeen(willBeSeen) {
      isSeen = willBeSeen;
      last = 0;
      trial.reset();
      if (isSeen) wake();
    },
    ride: start,
    setPlaying(willPlay) {
      if (willPlay && !isPaused) return start(shown, false);
      isPaused = !willPlay;
      last = 0;
      onPlay(willPlay);
      wake();
    },
    dispose() {
      isSeen = false;
      cancelAnimationFrame(frame);
      stage.dispose();
      spot.dispose();
    },
  };
}
