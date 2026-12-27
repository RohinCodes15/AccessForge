import { play, START, type Act } from "@/components/about/promise-state";
import { createPromiseScene } from "@/components/scene/promise-scene";

// The five examples of the accessibility page, each as its live scene leaves it.

const FRAME = { width: 960, height: 720 } as const;
/** What has been done in each of them. */
const DONE: readonly (readonly Act[])[] = [[], [{ kind: "tab" }], [], [], [{ kind: "send" }]];
export const PROMISE_NAMES = DONE.map((_, index) => `promise-${index + 1}`);

export async function shootPromise(index: number): Promise<HTMLCanvasElement> {
  const canvas = document.createElement("canvas");
  // The scene asks the page how large it is.
  canvas.style.cssText = `width:${FRAME.width}px;height:${FRAME.height}px`;
  document.body.append(canvas);
  const scene = await createPromiseScene(canvas, {
    isStill: true,
    onSettled: () => {},
    onAct: () => {},
  });
  scene.resize();
  scene.show(DONE[index]!.reduce(play, START));
  scene.goTo(index);
  // Copied at once: a canvas is only sure to keep what was drawn in the same task.
  const picture = Object.assign(document.createElement("canvas"), FRAME);
  picture.getContext("2d")!.drawImage(canvas, 0, 0, FRAME.width, FRAME.height);
  scene.dispose();
  canvas.remove();
  return picture;
}
