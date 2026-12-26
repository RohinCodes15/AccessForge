import { createSideScene } from "@/components/scene/side-scene";

// The four parts of the planner's story (AccessStory), each as its live scene leaves it.

export const STORY_PARTS = [0, 1, 2, 3] as const;
const FRAME = { width: 960, height: 720 } as const;

export async function shootStory(part: number): Promise<HTMLCanvasElement> {
  const canvas = document.createElement("canvas");
  // The scene asks the page how large it is.
  canvas.style.cssText = `width:${FRAME.width}px;height:${FRAME.height}px`;
  document.body.append(canvas);
  const scene = await createSideScene(canvas, {
    kind: "story",
    isStill: true,
    onSettled: () => {},
  });
  scene.resize();
  scene.setStory(part);
  // Copied at once: a canvas is only sure to keep what was drawn in the same task.
  const picture = Object.assign(document.createElement("canvas"), FRAME);
  picture.getContext("2d")!.drawImage(canvas, 0, 0, FRAME.width, FRAME.height);
  scene.dispose();
  canvas.remove();
  return picture;
}
