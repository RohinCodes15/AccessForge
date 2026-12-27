import { Fog, MathUtils, PerspectiveCamera } from "three";
import type { Occupant } from "@/components/pilot/report-windows";
import {
  buildApartments,
  buildHouseFront,
  buildStreetFront,
  buildStreetLamps,
  buildStreetTrees,
} from "./house-models";
import { houseView, onWayHome } from "./house-plan";
import { createPace } from "./pace";
import { breathe, createStage, softSpot } from "./stage";
import { during, flickering } from "./step-models";
import { createFinishes } from "./street-kit";
import { buildRider } from "./street-movers";
import { createTrial } from "./trial";

// The apartment house over the pilot page, where every lit window is a report. It plays one short
// evening: the lamps come on, the windows follow, and a neighbour comes home. Then it rests, and
// nothing is drawn until someone moves or clicks.

export type HouseScene = {
  /** Lights the windows that stand for a report. */
  readonly show: (occupants: readonly Occupant[]) => void;
  readonly replay: () => void;
  readonly swing: (angle: number, elevation: number) => void;
  readonly point: (x: number, y: number) => boolean;
  readonly leave: () => void;
  /** Sends a wave of light up the windows. */
  readonly poke: () => void;
  readonly resize: () => void;
  readonly setSeen: (isSeen: boolean) => void;
  readonly dispose: () => void;
};
type Options = { readonly isStill: boolean; readonly onSettled: () => void };

const NIGHT = { before: 0.25, lit: 0.62 } as const;
const FOG = { color: "#24494b", near: 490, far: 980 } as const;
/** Seen from the right, so that two walls of windows show. Radians. */
const VIEW = { yaw: 0.6, pitch: 0.12, entryYaw: 0.46, entryPitch: 0.1 } as const;
const SWING = { angle: 0.5, elevation: 0.16 } as const;
const RIDER_SIZE = 0.6;
/** The evening, in seconds. It ends within five, so nobody has to stop it. */
const EVENING = {
  camera: [0, 2.6],
  lamps: [0.5, 1.5],
  ride: [0.7, 3.2],
  doors: [2.3, 3.1],
  turn: [3.1, 3.5],
  wave: [3.4, 4.8],
  end: 4.8,
} as const;
/** The windows come on one by one: how long until the last one starts, and how long each takes. */
const STRIKES = { from: 1, apart: 0.12, last: 2.4, takes: 0.5 } as const;
const RIPPLE_S = 1.5;
const [FRAME_MS, LONGEST_STEP_S] = [1000 / 60, 0.05];

const stretch = (time: number, [from, to]: readonly [number, number]) => during(time, from, to);

export async function createHouseScene(
  canvas: HTMLCanvasElement,
  { isStill, onSettled }: Options,
): Promise<HouseScene> {
  const stage = await createStage(canvas, { x: 0, z: 0 });
  const { renderer, scene } = stage;
  scene.fog = new Fog(FOG.color, FOG.near, FOG.far);
  const finishes = createFinishes();
  const spot = softSpot();
  await breathe();
  const apartments = buildApartments(finishes);
  await breathe();
  const front = buildHouseFront(finishes, spot);
  const street = buildStreetFront(finishes);
  await breathe();
  const lamps = buildStreetLamps(finishes, spot);
  const trees = buildStreetTrees(finishes);
  await breathe();
  const rider = buildRider(finishes);
  rider.group.scale.setScalar(RIDER_SIZE);
  scene.add(
    apartments.house,
    ...apartments.others,
    ...front.parts,
    street,
    ...lamps.map(({ group }) => group),
    ...trees,
    rider.group,
  );
  const camera = new PerspectiveCamera(24, 1, 60, 1600);
  const [looks, now] = [
    { angle: 0, elevation: 0 },
    { angle: 0, elevation: 0 },
  ];
  let occupants: readonly Occupant[] = [];
  let [width, height] = [1, 1];
  let time: number = isStill ? EVENING.end : 0;
  /** When the windows were told whose they are, on the clock of the evening. */
  let shownAt = isStill ? -Infinity : 0;
  let ripple = 0;
  let isSeen = true;
  let isTooSlow = false;
  let frame = 0;
  let last: number | null = null;
  const [trial, pace] = [createTrial(), createPace()];

  function aim(): void {
    const away = 1 - MathUtils.smootherstep(stretch(time, EVENING.camera), 0, 1);
    const view = houseView(
      VIEW.yaw + now.angle - away * VIEW.entryYaw,
      VIEW.pitch + now.elevation + away * VIEW.entryPitch,
      width / height,
    );
    camera.fov = view.fieldOfView;
    camera.aspect = width / height;
    camera.position.set(...view.from);
    camera.lookAt(...view.at);
    camera.updateProjectionMatrix();
  }

  const strikesAt = (order: number) => {
    const apart = Math.min(STRIKES.apart, STRIKES.last / Math.max(1, occupants.length));
    return Math.max(STRIKES.from, shownAt) + order * apart;
  };
  const endsAt = () =>
    occupants.length
      ? Math.max(EVENING.end, strikesAt(occupants.length - 1) + STRIKES.takes)
      : EVENING.end;

  function comeHome(): void {
    const { x, z, heading, rolled } = onWayHome(
      MathUtils.smoothstep(stretch(time, EVENING.ride), 0, 1),
    );
    const turned = MathUtils.smootherstep(stretch(time, EVENING.turn), 0, 1);
    rider.group.position.set(x, 0, z);
    // At the door they turn round to whoever is watching.
    const facing = heading > Math.PI / 2 ? heading : heading + Math.PI * 2;
    rider.group.rotation.y = MathUtils.lerp(facing, Math.PI * 2 + VIEW.yaw, turned);
    rider.roll(rolled / RIDER_SIZE, time > EVENING.ride[0] && time < EVENING.ride[1]);
    rider.wave(stretch(time, EVENING.wave));
  }

  /** Puts everything where it is at this moment of the evening. */
  function arrange(seconds: number): void {
    const follow = isStill ? 1 : 1 - Math.exp(-seconds * 7);
    now.angle += (looks.angle - now.angle) * follow;
    now.elevation += (looks.elevation - now.elevation) * follow;
    aim();
    const dusk = stretch(time, EVENING.lamps);
    stage.fall(MathUtils.lerp(NIGHT.before, NIGHT.lit, dusk));
    lamps.forEach(({ shine }, index) =>
      shine(flickering(during(dusk, index * 0.25, 0.7 + index * 0.25)) * 0.8),
    );
    front.open(MathUtils.smoothstep(stretch(time, EVENING.doors), 0, 1));
    comeHome();
    apartments.light(
      occupants,
      (order) => flickering(during(time, strikesAt(order), strikesAt(order) + STRIKES.takes)),
      ripple,
    );
  }
  function draw(seconds: number): void {
    arrange(seconds);
    renderer.render(scene, camera);
  }

  const isMoving = () =>
    time < endsAt() ||
    ripple > 0 ||
    Math.abs(looks.angle - now.angle) + Math.abs(looks.elevation - now.elevation) > 0.001;

  function tick(at: number): void {
    frame = 0;
    if (!isSeen) return;
    const elapsed = last === null ? FRAME_MS : at - last;
    if (last !== null && pace.givesWay(elapsed)) return run();
    last = at;
    const seconds = Math.min(elapsed / 1000, LONGEST_STEP_S);
    time = Math.min(endsAt(), time + seconds);
    ripple = ripple > 0 && ripple < 1 ? Math.min(1, ripple + seconds / RIPPLE_S) : 0;
    draw(seconds);
    if (!isTooSlow && trial.isTooSlow(elapsed)) {
      // Too slow here: the evening is over at once.
      isTooSlow = true;
      stage.simplify(width, height);
      [time, ripple] = [endsAt(), 0];
      draw(0);
      onSettled();
    }
    if (isMoving()) return run();
    last = null;
    trial.reset();
  }
  function run(): void {
    if (!frame) frame = requestAnimationFrame(tick);
  }
  /** Draws whatever has changed: at once with reduced motion, otherwise over the next moments. */
  function wake(): void {
    if (!isSeen) return;
    if (!isStill) return run();
    time = endsAt();
    draw(0);
  }

  // Not drawn yet: the first drawing would hold the page up until every shader is ready.
  arrange(0);
  await stage.prepare(camera);
  return {
    show(next) {
      occupants = next;
      shownAt = isStill || isTooSlow ? -Infinity : time;
      wake();
    },
    replay() {
      if (isStill || isTooSlow) return;
      [time, shownAt, ripple] = [0, 0, 0];
      wake();
    },
    swing(angle, elevation) {
      looks.angle = MathUtils.clamp(looks.angle + angle, -SWING.angle, SWING.angle);
      looks.elevation = MathUtils.clamp(
        looks.elevation + elevation,
        -SWING.elevation / 2,
        SWING.elevation,
      );
      wake();
    },
    point: () => false,
    leave: () => {},
    poke() {
      if (isStill || isTooSlow || ripple > 0) return;
      ripple = 0.001;
      wake();
    },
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
      stage.dispose();
      spot.dispose();
    },
  };
}
