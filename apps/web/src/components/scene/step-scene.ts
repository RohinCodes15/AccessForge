import { MathUtils, PerspectiveCamera, Raycaster, Vector2 } from "three";
import { SUBJECTS, type Act, type Story } from "@/components/home/how-it-works";
import { noteMotion } from "@/lib/webgl";
import { breathe, createStage, softSpot } from "./stage";
import { buildPost, buildSidewalk, FONT, SPACING, type Cursor, type Station } from "./step-models";
import { buildPlan } from "./step-plan";
import { buildReport } from "./step-report";
import { buildVerify } from "./step-verify";
import { createFinishes } from "./street-kit";
import { createTrial } from "./trial";

// The three stations of "how it works" stand along one sidewalk. The camera walks from lamp to
// lamp, and what stands under each can be used. Nothing is drawn while nothing changes.

export type StepScene = {
  readonly resize: () => void;
  readonly setSeen: (isSeen: boolean) => void;
  /** Walks on to one of the stations. Its lamp strikes the first time. */
  readonly goTo: (index: number) => void;
  /** Shows what has been done so far. */
  readonly show: (story: Story) => void;
  /** Points at a place in the picture, each way from -1 to 1, and says how the pointer looks. */
  readonly point: (x: number, y: number) => Cursor;
  readonly press: (x: number, y: number) => void;
  readonly release: () => void;
  /** Lets go of what is held, without doing anything. */
  readonly cancel: () => void;
  readonly leave: () => void;
  readonly dispose: () => void;
};
type Options = {
  /** The words of each step. On a phone they lie over the lower part of the picture. */
  readonly panels: readonly Element[];
  readonly isStill: boolean;
  readonly onSettled: () => void;
  /** Tells what the reader did in the picture. */
  readonly onAct: (act: Act) => void;
};

const FIELD_OF_VIEW = 20;
/**
 * Where the camera stands at each station: level with the tools, and above the model. `x` and `y`
 * are the middle of what it shows, and `wide` and `tall` how much has to fit in.
 */
const VIEWS = [
  { angle: 0.3, elevation: 0.2, x: 3, y: 28, wide: 124, tall: 92 },
  { angle: 0.14, elevation: 0.16, x: 3, y: 27, wide: 124, tall: 92 },
  { angle: 0.36, elevation: 0.56, x: 1, y: 21, wide: 124, tall: 110 },
] as const;
const LEAN = { across: 0.1, down: 0.035 } as const;
/** How fast the camera sets off and settles, and how far it steps back on the way. */
const WALK = { speed: 4.6, stepsBack: 0.09 } as const;
/** The next lamp strikes just before the camera is there. */
const STRIKES_AFTER_S = 0.45;
/** By then everything has come to rest: after something was done, and after the pointer moved. */
const AWAKE_MS = 7000;
const POINTED_MS = 1200;
const LONGEST_STEP_S = 0.05;
/** One step this long takes everything to where it ends up. */
const SETTLED_S = 30;

async function loadPhotos(): Promise<readonly HTMLImageElement[]> {
  return Promise.all(
    SUBJECTS.map(async (type) => {
      const photo = new Image();
      photo.src = `/pictures/barrier-${type}.webp`;
      await photo.decode();
      return photo;
    }),
  );
}

export async function createStepScene(
  canvas: HTMLCanvasElement,
  { panels, isStill, onSettled, onAct }: Options,
): Promise<StepScene> {
  const [photos] = await Promise.all([loadPhotos(), document.fonts.load(`800 48px ${FONT}`)]);
  const stage = createStage(canvas, { x: SPACING, z: 0 });
  const { renderer, scene } = stage;
  const supplies = { finishes: createFinishes(), spot: softSpot(), photos, onAct };
  const camera = new PerspectiveCamera(FIELD_OF_VIEW, 1, 10, 2000);
  const builders = [buildReport, buildVerify, buildPlan];
  scene.add(buildSidewalk(supplies.finishes, builders.length));
  const stations: (Station & {
    readonly strike: (time: number) => void;
    /** Seconds since its lamp struck, or null before that. */
    time: number | null;
  })[] = [];
  for (const [index, build] of builders.entries()) {
    await breathe();
    const station = build(supplies);
    const post = buildPost(supplies, index + 1);
    station.group.position.x = index * SPACING;
    station.group.add(post.group);
    scene.add(station.group);
    stations.push({ ...station, strike: post.strike, time: null });
  }
  stage.fall(0.45);
  await stage.prepare(camera);
  for (const picture of stations.flatMap(({ pictures }) => pictures)) {
    renderer.initTexture(picture);
    await breathe();
  }

  const trial = createTrial();
  const [raycaster, pointer] = [new Raycaster(), new Vector2()];
  const walk = { goal: 0, at: 0, speed: 0 };
  const lean = { x: 0, y: 0, atX: 0, atY: 0 };
  let hasArrived = false;
  let isShown = false;
  let isHeld = false;
  let isSeen = true;
  let frame = 0;
  let last: number | null = null;
  let awakeUntil = 0;
  let width = 1;
  let height = 1;
  /** The share of the picture that lies under the words. */
  const covered = { goal: 0, at: 0 };
  const here = () => stations[walk.goal]!;

  function measure(): void {
    const box = canvas.getBoundingClientRect();
    const words = panels[walk.goal]?.getBoundingClientRect();
    [width, height] = [box.width || 1, box.height || 1];
    // On a wide window the two stand side by side.
    const isBeside = !words || box.left > words.left + 1;
    covered.goal = isBeside ? 0 : MathUtils.clamp((box.bottom - words.top) / height, 0, 0.75);
  }

  function look(seconds: number): void {
    if (seconds > 1) Object.assign(walk, { at: walk.goal, speed: 0 });
    walk.speed += (WALK.speed ** 2 * (walk.goal - walk.at) - 2 * WALK.speed * walk.speed) * seconds;
    walk.at += walk.speed * seconds;
    lean.atX = MathUtils.damp(lean.atX, lean.x, 6, seconds);
    lean.atY = MathUtils.damp(lean.atY, lean.y, 6, seconds);
    const from = VIEWS[MathUtils.clamp(Math.floor(walk.at), 0, VIEWS.length - 1)]!;
    const to = VIEWS[MathUtils.clamp(Math.floor(walk.at) + 1, 0, VIEWS.length - 1)]!;
    const between = (key: keyof (typeof VIEWS)[number]) =>
      MathUtils.lerp(from[key], to[key], walk.at - Math.floor(walk.at));
    const angle = between("angle") + lean.atX * LEAN.across;
    const elevation = between("elevation") - lean.atY * LEAN.down;
    camera.aspect = width / height;
    covered.at = MathUtils.damp(covered.at, covered.goal, 5, seconds);
    // The station fits into what is left above the words, and the camera shows the rest below it.
    const free = height * (1 - covered.at);
    const tall = Math.max(between("tall"), (between("wide") * free) / width) * (height / free);
    camera.setViewOffset(width, height, 0, (height - free) / 2, width, height);
    const distance =
      (tall / 2 / Math.tan(MathUtils.degToRad(FIELD_OF_VIEW / 2))) *
      (1 + Math.min(1, Math.abs(walk.speed)) * WALK.stepsBack);
    const [x, y] = [walk.at * SPACING + between("x"), between("y")];
    camera.position.set(
      x + Math.sin(angle) * Math.cos(elevation) * distance,
      y + Math.sin(elevation) * distance,
      Math.cos(angle) * Math.cos(elevation) * distance,
    );
    camera.lookAt(x, y, 0);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  }

  function draw(seconds: number): void {
    look(seconds);
    stations.forEach((station, index) => {
      if (station.time !== null) station.time += seconds;
      const time = station.time ?? -1;
      station.strike(time);
      if (Math.abs(index - walk.at) < 1.1) station.play(seconds, time);
    });
    renderer.render(scene, camera);
  }

  function tick(now: number): void {
    frame = 0;
    if (!isSeen) return;
    // Another picture down the page can wait to be built until nothing moves in this one.
    noteMotion();
    const elapsed = last === null ? 16 : now - last;
    last = now;
    draw(Math.min(elapsed / 1000, LONGEST_STEP_S));
    if (now < awakeUntil) frame = requestAnimationFrame(tick);
    else last = null;
    if (!trial.isTooSlow(elapsed)) return;
    stage.simplify(width, height);
    // A new size clears the canvas, and this may have been the last frame.
    draw(0);
    onSettled();
  }
  function wake(ms = AWAKE_MS): void {
    if (isStill) return draw(SETTLED_S);
    awakeUntil = Math.max(awakeUntil, performance.now() + ms);
    if (isSeen && !frame) frame = requestAnimationFrame(tick);
  }
  function aim(x: number, y: number): Raycaster {
    raycaster.setFromCamera(pointer.set(x, y), camera);
    return raycaster;
  }

  return {
    resize() {
      measure();
      covered.at = covered.goal;
      stage.resize(width, height);
      draw(0);
    },
    setSeen(willBeSeen) {
      isSeen = willBeSeen;
      last = null;
      trial.reset();
      if (isSeen) wake();
    },
    goTo(index) {
      if (index !== walk.goal) {
        here().cancel();
        here().point(null);
      }
      walk.goal = index;
      // A picture that has only just been made starts where the reader is.
      if (!hasArrived) walk.at = index;
      here().time ??= hasArrived ? -STRIKES_AFTER_S : 0;
      hasArrived = true;
      measure();
      wake();
    },
    show(story) {
      stations.forEach((station) => station.show(story, isStill || !isShown));
      isShown = true;
      measure();
      wake();
    },
    point(x, y) {
      // The camera holds still while something is carried.
      if (!isHeld) Object.assign(lean, { x, y });
      const cursor = here().point(aim(x, y));
      wake(POINTED_MS);
      return cursor;
    },
    press(x, y) {
      isHeld = true;
      here().point(aim(x, y));
      here().press(raycaster);
      wake();
    },
    release() {
      if (!isHeld) return;
      isHeld = false;
      here().release();
      wake();
    },
    cancel() {
      isHeld = false;
      here().cancel();
      wake();
    },
    leave() {
      Object.assign(lean, { x: 0, y: 0 });
      here().point(null);
      wake(POINTED_MS);
    },
    dispose() {
      isSeen = false;
      cancelAnimationFrame(frame);
      stage.dispose();
      supplies.spot.dispose();
    },
  };
}
