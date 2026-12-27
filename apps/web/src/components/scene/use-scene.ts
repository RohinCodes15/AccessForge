import { useEffect, useRef, useState } from "react";
import { usePrefersReducedMotion } from "@/components/motion/use-prefers-reduced-motion";
import { hasGraphicsChip, whenIdle, whenStill } from "@/lib/webgl";
import type { StreetScene, StreetView } from "./street-scene";

/**
 * How far off a scene is built. A wheel scrolls on the same thread that builds, so there the whole
 * page is ready before the reader sets off. Fingers scroll on their own, so phones build only what
 * comes next.
 */
const nearby = () => (window.matchMedia?.("(pointer: fine)").matches ? "1800% 0px" : "400% 0px");

type Job = { readonly box: Element; readonly run: () => Promise<void> };
let waiting: readonly Job[] = [];
let isBuilding = false;

/** How far a box is from being seen. */
function distanceTo({ box }: Job): number {
  const { top, bottom } = box.getBoundingClientRect();
  return Math.max(top - window.innerHeight, -bottom, 0);
}

/** Builds one scene after another. What the reader is nearest to goes first. */
async function buildWaiting(): Promise<void> {
  if (isBuilding) return;
  isBuilding = true;
  while (waiting.length) {
    const next = waiting.reduce((a, b) => (distanceTo(b) < distanceTo(a) ? b : a));
    waiting = waiting.filter((job) => job !== next);
    await next.run();
  }
  isBuilding = false;
}

/**
 * Has `run` build a scene in its turn, so that no two are built at once. Returns what calls it off
 * before that. `run` sees to its own errors.
 */
export function queueBuild(box: Element, run: () => Promise<void>): () => void {
  const job = { box, run };
  waiting = [...waiting, job];
  const cancelIdle = whenIdle(() => void buildWaiting());
  return () => {
    waiting = waiting.filter((other) => other !== job);
    cancelIdle();
  };
}

type Scene = {
  readonly resize: () => void;
  readonly setSeen: (isSeen: boolean) => void;
  readonly dispose: () => void;
};
type Build<T> = (
  canvas: HTMLCanvasElement,
  options: {
    /** What the canvas stands in, with any labels. */
    readonly box: HTMLElement;
    readonly isStill: boolean;
    readonly onSettled: () => void;
  },
) => Promise<T>;

/** A jump down the page can report a thing twice at once, out of view and then in: the last counts. */
export const isInView = (entries: readonly IntersectionObserverEntry[]) =>
  entries.at(-1)?.isIntersecting ?? true;

/** Builds the street corner, looking at one `fixed` view or following the story. */
export const buildStreet =
  (fixed?: StreetView): Build<StreetScene> =>
  async (canvas, { box, ...options }) => {
    const { createStreetScene } = await import("./street-scene");
    const tags = [...box.querySelectorAll<HTMLElement>("[data-label]")];
    return createStreetScene(canvas, {
      ...options,
      fixed,
      labels: Object.fromEntries(tags.map((tag) => [tag.dataset.label, tag])),
    });
  };

/**
 * Loads a 3D scene into a canvas before it comes into view, stops it whenever it cannot be seen, and
 * puts it away once it is far off. `isFlat` says that there will be no scene: 3D is not available,
 * would be drawn without a graphics chip, or failed. Only then may a flat drawing stand in. Shown
 * while a scene is on its way, it would look like an old page that turns into the new one.
 */
export function useScene<T extends Scene>({
  build,
  onReady,
}: {
  /** Used once for each canvas; later ones are ignored. */
  readonly build: Build<T>;
  readonly onReady?: (scene: T) => void;
}) {
  const boxRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sceneRef = useRef<T | null>(null);
  const readyRef = useRef(onReady);
  const buildRef = useRef(build);
  const isStill = usePrefersReducedMotion();
  const [state, setState] = useState<"drawing" | "moving" | "still">("drawing");
  const [isFlat, setIsFlat] = useState(false);
  const [isNear, setIsNear] = useState(false);

  useEffect(() => {
    readyRef.current = onReady;
  }, [onReady]);

  useEffect(() => {
    if (!boxRef.current) return;
    if (!hasGraphicsChip()) {
      const frame = requestAnimationFrame(() => setIsFlat(true));
      return () => cancelAnimationFrame(frame);
    }
    let cancelChange = () => {};
    const range = new IntersectionObserver(
      (entries) => {
        cancelChange();
        // Building a scene and putting it away both take long enough to hold up a scroll.
        cancelChange = whenStill(() => setIsNear(isInView(entries)));
      },
      { rootMargin: nearby() },
    );
    range.observe(boxRef.current);
    return () => {
      cancelChange();
      range.disconnect();
      // Next keeps a page that was left, hidden. On return it needs a new canvas, so a new key.
      setIsNear(false);
    };
  }, []);

  useEffect(() => {
    const [box, canvas] = [boxRef.current, canvasRef.current];
    if (!box || !canvas || !isNear) return;
    let isCancelled = false;
    const observers: { disconnect: () => void }[] = [];
    const cancelBuild = queueBuild(box, async () => {
      try {
        // Even the first piece of the work must not hold up what is moving.
        await new Promise<void>(whenStill);
        if (isCancelled) return;
        const onSettled = () => setState("still");
        const scene = await buildRef.current(canvas, { box, isStill, onSettled });
        // The first drawing is the slowest.
        await new Promise<void>(whenStill);
        // The reader may have left while it was being built.
        if (isCancelled) return scene.dispose();
        sceneRef.current = scene;
        readyRef.current?.(scene);
        const sizes = new ResizeObserver(() => scene.resize());
        sizes.observe(canvas);
        const views = new IntersectionObserver((entries) => scene.setSeen(isInView(entries)));
        views.observe(canvas);
        observers.push(sizes, views);
        setState(isStill ? "still" : "moving");
      } catch (error) {
        console.error("The 3D street could not be drawn", error);
        // The drawing underneath tells the same story.
        if (!isCancelled) setIsFlat(true);
      }
    });
    return () => {
      isCancelled = true;
      cancelBuild();
      observers.forEach((observer) => observer.disconnect());
      sceneRef.current?.dispose();
      sceneRef.current = null;
      setState("drawing");
      setIsFlat(false);
    };
  }, [isStill, isNear]);

  // A canvas whose scene was put away cannot draw again, so each scene gets a new one.
  return {
    boxRef,
    canvasRef,
    canvasKey: `${isStill}-${isNear}`,
    sceneRef,
    state,
    isFlat,
    setState,
    isStill,
  };
}
