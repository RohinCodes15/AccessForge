import { PerspectiveCamera } from "three";
import { buildCurb, curbView, type CurbLook } from "./curb-models";
import { createStage } from "./stage";
import { createFinishes } from "./street-kit";

// The cut-out block of the barrier details, live. Drawn only when something about it changes.

const NIGHT = 0.3;
const NEAR_AND_FAR = [5, 2000] as const;
/** How quickly the block follows, as a share of what is left each second. */
const FOLLOW = 14;
const CLOSE_ENOUGH = 0.05;
const LONGEST_STEP_S = 0.05;

export type CurbScene = {
  readonly resize: () => void;
  readonly setSeen: (isSeen: boolean) => void;
  readonly dispose: () => void;
  /** Turns the block to these degrees: smoothly, or at once under a hand that drags it. */
  readonly turn: (yaw: number, pitch: number, atOnce: boolean) => void;
};

/** The shorter way round from one direction to another. */
const shortest = (from: number, to: number) => ((((to - from + 180) % 360) + 360) % 360) - 180;

export async function createCurbScene(
  canvas: HTMLCanvasElement,
  { look, isStill }: { readonly look: CurbLook; readonly isStill: boolean },
): Promise<CurbScene> {
  const stage = createStage(canvas, { x: 0, z: 0 });
  stage.fall(NIGHT);
  stage.scene.add(...buildCurb(createFinishes(), look));
  const camera = new PerspectiveCamera(curbView(0, 0, 1).fieldOfView, 1, ...NEAR_AND_FAR);
  let [width, height, frame, last] = [1, 1, 0, 0];
  let isSeen = false;
  let shown = { yaw: 0, pitch: 0 };
  let goal = shown;

  function draw(): void {
    const { from, at } = curbView(shown.yaw, shown.pitch, width / height);
    camera.position.set(...from);
    camera.lookAt(...at);
    stage.renderer.render(stage.scene, camera);
  }
  function tick(now: number): void {
    frame = 0;
    if (!isSeen) return;
    const seconds = Math.min((now - last) / 1000, LONGEST_STEP_S);
    last = now;
    const share = 1 - Math.exp(-seconds * FOLLOW);
    const [yaw, pitch] = [shortest(shown.yaw, goal.yaw), goal.pitch - shown.pitch];
    const isThere = Math.abs(yaw) + Math.abs(pitch) < CLOSE_ENOUGH;
    shown = isThere ? goal : { yaw: shown.yaw + yaw * share, pitch: shown.pitch + pitch * share };
    draw();
    if (!isThere) frame = requestAnimationFrame(tick);
  }

  await stage.prepare(camera);
  return {
    resize() {
      [width, height] = [canvas.clientWidth || 1, canvas.clientHeight || 1];
      stage.resize(width, height);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      draw();
    },
    setSeen(willBeSeen) {
      isSeen = willBeSeen;
      if (isSeen) draw();
    },
    turn(yaw, pitch, atOnce) {
      goal = { yaw, pitch };
      if (isStill || atOnce || !isSeen) {
        shown = goal;
        if (!frame) draw();
        return;
      }
      if (frame) return;
      last = performance.now();
      frame = requestAnimationFrame(tick);
    },
    dispose() {
      isSeen = false;
      cancelAnimationFrame(frame);
      stage.dispose();
    },
  };
}
