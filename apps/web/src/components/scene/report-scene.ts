import { AdditiveBlending, Group, MathUtils, Mesh, PerspectiveCamera, Vector3 } from "three";
import { snap } from "@/components/home/block-story";
import { BEGINNING, goalOf, isTold, tell, type Story } from "@/components/report/report-story";
import { CURB } from "@/components/home/story-path";
import type { BarrierType } from "@/lib/barriers";
import type { RepairStage } from "@/lib/repair-stage";
import { buildParkedTruck, CONES, curbView, place } from "./curb-models";
import { createPace } from "./pace";
import { buildPlace, grow, heightOf } from "./report-models";
import { breathe, createStage, sharpenShadows, softSpot } from "./stage";
import { buildRing, CORAL, during, flickering } from "./step-models";
import { buildPin } from "./step-report";
import { buildLamp } from "./street-greenery";
import { assemble, createFinishes, type Finishes } from "./street-kit";
import { buildBits, buildRider } from "./street-movers";
import { cone } from "./street-repairs";
import { createTrial } from "./trial";

// The live block on "Track a report". It plays once how the place got to where the report stands,
// and then rests: nothing is drawn until the reader turns it or the status changes.

export type ReportScene = {
  /** Plays on to where the report stands now. */
  readonly show: (stage: RepairStage) => void;
  readonly replay: () => void;
  readonly swing: (angle: number, elevation: number) => void;
  readonly point: (x: number, y: number) => boolean;
  readonly leave: () => void;
  readonly poke: (x: number, y: number) => void;
  readonly resize: () => void;
  readonly setSeen: (isSeen: boolean) => void;
  readonly dispose: () => void;
};
type Options = {
  readonly type: BarrierType;
  readonly isStill: boolean;
  readonly onSettled: () => void;
};

/** It gets darker as the lamp comes on. */
const NIGHT = { before: 0.35, lit: 0.8 } as const;
const SHADOW_REACH = 70;
const [YAW_DEG, PITCH_DEG] = [-32, -24];
/** The block turns this much into place as it rises. */
const ENTRY_DEG = 34;
const ENTRY_DROP = 16;
const SWING = { angle: 1.1, down: 0.25, up: 0.6 } as const;
const RIDER_SIZE = 0.7;
const TRUCK_DROP = 26;
const PIN = { size: 0.62, waits: 9 } as const;
const LAMP = { x: 31, z: -27, size: 0.5, power: 1, pool: 0.36, turn: Math.PI + 0.45 } as const;
/** The last part of the ride is a wave. */
const ARRIVES_AT = 0.72;
const [FRAME_MS, LONGEST_STEP_S] = [1000 / 60, 0.05];
/** How much of the block has to be on the screen before it plays. */
const SEEN_SHARE = 0.4;
/** How long bits that fly may take to land. */
const BITS_S = 2.3;
const DUST = ["#c9d3d1", "#8fa3a6", "#e9eeec"] as const;

function buildSmallLamp(finishes: Finishes) {
  const lamp = buildLamp(finishes, softSpot());
  place(lamp.group, LAMP.x, LAMP.z, LAMP.size, LAMP.turn);
  lamp.group.children.forEach((part) => {
    // Its pool of light must end on the sidewalk.
    if (part instanceof Mesh && part.material.blending === AdditiveBlending)
      part.scale.setScalar(LAMP.pool);
  });
  return lamp;
}

/** Everything that can stand on the block, whatever the status, so a new one has nothing to build. */
async function buildModels(type: BarrierType) {
  const finishes = createFinishes();
  await breathe();
  const street = buildPlace(finishes, type);
  await breathe();
  const lamp = buildSmallLamp(finishes);
  const pin = buildPin(finishes);
  const ring = buildRing(CORAL);
  ring.ring.rotation.x = -Math.PI / 2;
  const cones = CONES.map(([x, z]) => place(assemble(cone(0, 0), finishes), x, z));
  await breathe();
  const truck = buildParkedTruck(finishes);
  const rider = buildRider(finishes);
  rider.group.scale.setScalar(RIDER_SIZE);
  const bits = buildBits();
  return { street, lamp, pin, ring, cones, truck, rider, bits };
}
type Models = Awaited<ReturnType<typeof buildModels>>;

/** Puts everything where it is at one moment of the story. */
function arrange(models: Models, type: BarrierType, story: Story, clock: number): void {
  const { street, lamp, pin, ring, cones, truck, rider } = models;
  street.mend(story.mended);
  lamp.shine(flickering(story.lamp) * LAMP.power);
  lamp.group.position.y = street.heightAtLamp(story.mended, LAMP.x);

  const [x, y, z] = street.way.pin;
  const landed = Math.max(0, story.pin - 1);
  grow(pin, snap(Math.min(1, story.pin)), PIN.size);
  pin.position.set(x, y + PIN.waits * (1 - landed ** 2), z);
  ring.ring.position.set(x, y + 0.6, z);
  ring.ring.visible = story.pin > 0;
  ring.ring.scale.setScalar(MathUtils.lerp(4, 7, landed));
  ring.ring.material.opacity = Math.min(1, story.pin) * MathUtils.lerp(0.45, 0.8, landed);

  cones.forEach((each, index) => {
    const share = during(story.cones, index * 0.15, 0.55 + index * 0.15);
    grow(each, snap(share));
    each.position.y = (1 - share) ** 2 * 14;
  });
  truck.group.visible = story.truck > 0;
  truck.group.position.y = -CURB + (1 - story.truck) ** 2 * TRUCK_DROP;
  // The drum turns only while the crew is at work.
  truck.work(story.mended > 0 && story.mended < 1 ? clock : 0);

  const { from, to } = street.way;
  const share = MathUtils.smoothstep(story.ride, 0, ARRIVES_AT);
  const [way, back] = [Math.hypot(to[0] - from[0], to[1] - from[1]), 2.5];
  const at = MathUtils.lerp(from[1], to[1], share);
  const isUphill = type === "missing_curb_ramp";
  const [front, rear] = isUphill ? [heightOf(type, at - back), heightOf(type, at + back)] : [0, 0];
  rider.group.position.set(MathUtils.lerp(from[0], to[0], share), (front + rear) / 2, at);
  // There, the traveller turns to the reader.
  const turned = MathUtils.smootherstep(story.ride, ARRIVES_AT - 0.06, ARRIVES_AT + 0.1);
  const heading = isUphill ? Math.PI : Math.PI / 2;
  rider.group.rotation.set(
    -Math.atan2(front - rear, back * 2),
    MathUtils.lerp(heading, Math.PI / 5, turned),
    0,
    "YXZ",
  );
  rider.roll((share * way) / RIDER_SIZE, story.ride > 0 && story.ride < ARRIVES_AT);
  rider.wave(during(story.ride, ARRIVES_AT, 1));
}

/** Builds the block a piece at a time, so the page stays smooth while it does. */
export async function createReportScene(
  canvas: HTMLCanvasElement,
  { type, isStill, onSettled }: Options,
): Promise<ReportScene> {
  const stage = await createStage(canvas, { x: 0, z: 0 });
  const { renderer, scene } = stage;
  stage.fall(NIGHT.before);
  sharpenShadows(scene, SHADOW_REACH);
  const models = await buildModels(type);
  const { street, lamp, pin, ring, cones, truck, rider, bits } = models;
  const block = new Group();
  block.add(street.group, lamp.group, pin, ring.ring, ...cones);
  block.add(truck.group, rider.group, bits.mesh);
  scene.add(block);
  const camera = new PerspectiveCamera(30, 1, 10, 900);
  const looks = { angle: 0, elevation: 0 };
  const now = { ...looks };
  let [width, height] = [1, 1];

  function aim(entry: number): void {
    const { fieldOfView, from, at } = curbView(
      YAW_DEG - MathUtils.radToDeg(now.angle) + (1 - entry) * ENTRY_DEG,
      PITCH_DEG - MathUtils.radToDeg(now.elevation),
      width / height,
    );
    camera.fov = fieldOfView;
    camera.aspect = width / height;
    camera.position.set(...from);
    camera.lookAt(...at);
    camera.updateProjectionMatrix();
  }
  aim(1);
  // Everything is there while the shaders are built, so nothing has to wait for its own.
  await stage.prepare(camera);

  let story = BEGINNING;
  let goal: Story | null = null;
  let clock = 0;
  let isSeen = true;
  let isBegun = isStill;
  let isTooSlow = false;
  let hasSettled = false;
  let frame = 0;
  let last: number | null = null;
  const [trial, pace] = [createTrial(), createPace()];

  const burst = (at: Vector3, count: number, colors: readonly string[], up: number) =>
    bits.burst({ at, count, colors, spread: 9, up, fall: 34 }, clock);
  /** Lets the ground answer to what has just happened on it. */
  function answer(was: Story): void {
    const passes = (part: keyof Story, at: number) => was[part] < at && story[part] >= at;
    const [x, y, z] = street.way.pin;
    const middle = new Vector3(0, 2, type === "missing_curb_ramp" ? 0 : -13);
    if (passes("pin", 2)) burst(new Vector3(x, y + 1, z), 8, DUST, 9);
    if (passes("mended", 0.15)) burst(middle, 16, DUST, 13);
    if (passes("mended", 0.6)) burst(middle, 14, DUST, 11);
    if (passes("truck", 1)) burst(truck.group.position.clone(), 10, DUST, 8);
  }

  function draw(seconds: number): void {
    const was = story;
    if (goal && isBegun) story = isStill || isTooSlow ? goal : tell(story, goal, seconds);
    if (!isStill && !isTooSlow) answer(was);
    const follow = isStill ? 1 : 1 - Math.exp(-seconds * 7);
    now.angle += (looks.angle - now.angle) * follow;
    now.elevation += (looks.elevation - now.elevation) * follow;
    const entry = MathUtils.smootherstep(story.block, 0, 1);
    aim(entry);
    block.position.y = (entry - 1) * ENTRY_DROP;
    block.scale.setScalar(MathUtils.lerp(0.72, 1, entry));
    stage.fall(MathUtils.lerp(NIGHT.before, NIGHT.lit, story.lamp));
    arrange(models, type, story, clock);
    bits.move(isTooSlow ? Infinity : clock);
    renderer.render(scene, camera);
  }

  let restless = 0;
  /** Whether anything is still on its way. */
  function isMoving(): boolean {
    if (goal && isBegun && !isTold(story, goal)) return true;
    return Math.abs(looks.angle - now.angle) + Math.abs(looks.elevation - now.elevation) > 0.001;
  }
  function tick(time: number): void {
    frame = 0;
    if (!isSeen) return;
    const elapsed = last === null ? FRAME_MS : time - last;
    if (last !== null && pace.givesWay(elapsed)) {
      run();
      return;
    }
    last = time;
    const seconds = Math.min(elapsed / 1000, LONGEST_STEP_S);
    clock += seconds;
    draw(seconds);
    if (!isTooSlow && trial.isTooSlow(elapsed)) {
      // Too slow here: from now on the block shows each status at once.
      isTooSlow = true;
      stage.simplify(width, height);
      draw(0);
    }
    // The last bits are still in the air when the story ends.
    restless = isMoving() ? BITS_S : restless - seconds;
    if (restless > 0) run();
    else rest();
  }
  function rest(): void {
    last = null;
    trial.reset();
    if (hasSettled || !goal || !isBegun) return;
    hasSettled = true;
    onSettled();
  }
  function run(): void {
    if (!frame) frame = requestAnimationFrame(tick);
  }
  /** Draws whatever has changed: at once with reduced motion, otherwise over the next moments. */
  function wake(): void {
    if (!isSeen) return;
    if (isStill) draw(0);
    else run();
  }
  // It waits until the reader has it in view.
  const watch = new IntersectionObserver(
    (entries) => {
      if (!entries.at(-1)?.isIntersecting) return;
      watch.disconnect();
      isBegun = true;
      wake();
    },
    { threshold: SEEN_SHARE },
  );
  if (!isStill) watch.observe(canvas);

  function replay(): void {
    if (isStill) return;
    // Asked for, it plays even on a slow computer, until that proves too slow once more.
    isTooSlow = false;
    trial.reset();
    story = { ...BEGINNING, block: 1 };
    wake();
  }
  return {
    show(next) {
      goal = goalOf(next);
      wake();
    },
    replay,
    swing(angle, elevation) {
      looks.angle = MathUtils.clamp(looks.angle + angle, -SWING.angle, SWING.angle);
      looks.elevation = MathUtils.clamp(looks.elevation + elevation, -SWING.down, SWING.up);
      wake();
    },
    point: () => false,
    leave: () => {},
    poke: replay,
    resize() {
      width = canvas.clientWidth || 1;
      height = canvas.clientHeight || 1;
      stage.resize(width, height);
      draw(0);
    },
    setSeen(willBeSeen) {
      isSeen = willBeSeen;
      last = null;
      trial.reset();
      if (isSeen) wake();
    },
    dispose() {
      cancelAnimationFrame(frame);
      isSeen = false;
      watch.disconnect();
      stage.dispose();
    },
  };
}
