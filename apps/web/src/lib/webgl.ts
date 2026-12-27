const SOFTWARE = /swiftshader|llvmpipe|softpipe|software|basic render/i;

/** Whether this browser can draw in 3D at all. */
export function canDrawWebGl(): boolean {
  return webGlRenderer() !== null;
}

/** Whether it draws in 3D on a graphics chip, and not slowly on the processor. */
export function hasGraphicsChip(): boolean {
  const renderer = webGlRenderer();
  return renderer !== null && !SOFTWARE.test(renderer);
}

let known: string | undefined;

/** The name of what draws, empty when the browser keeps it to itself. Null without WebGL. */
function webGlRenderer(): string | null {
  // Asking takes a while, and the answer stays. Without a free context there may be one later.
  if (known !== undefined) return known;
  try {
    const context = document.createElement("canvas").getContext("webgl2");
    if (!context) return null;
    const details = context.getExtension?.("WEBGL_debug_renderer_info");
    const name = details ? String(context.getParameter(details.UNMASKED_RENDERER_WEBGL)) : "";
    // Browsers allow only a few contexts at a time, so this one is handed back.
    context.getExtension?.("WEBGL_lose_context")?.loseContext();
    known = name;
    return name;
  } catch {
    return null;
  }
}

/**
 * Runs once the browser has nothing more urgent to do, or at the latest after `timeout`. Safari has
 * no requestIdleCallback.
 */
export function whenIdle(run: () => void, timeout = 1500): () => void {
  if (typeof window.requestIdleCallback === "function") {
    const id = window.requestIdleCallback(run, { timeout });
    return () => window.cancelIdleCallback(id);
  }
  const id = window.setTimeout(run, 200);
  return () => window.clearTimeout(id);
}

/** How long after it last moved the page counts as standing still. */
const STILL_AFTER_MS = 150;
/** How long heavy work can go on slowing down the frames after it. */
const WORK_ECHOES_MS = 1000;
let movedAt = -Infinity;
let workedAt = -Infinity;

/** What moves in a picture counts like a scroll: heavy work would show there too. */
export const noteMotion = (): void => {
  movedAt = performance.now();
};

/** Pictures not drawn yet, of stories that one scroll plays from their start to their end. */
const MISSING = '[data-paced] canvas[data-street="drawing"]';
/** Whether the reader is at such a story. The page moves until it is over, too late for its picture. */
const isAtMissing = () =>
  [...document.querySelectorAll(MISSING)].some((canvas) => {
    const { top, bottom } = canvas.closest("[data-paced]")!.getBoundingClientRect();
    return top <= 0 && bottom >= window.innerHeight;
  });
if (typeof window !== "undefined") {
  window.addEventListener("scroll", () => isAtMissing() || noteMotion(), { passive: true });
}

/**
 * Runs in the next frame in which the page stands still, so that a scroll never has to wait for
 * heavy work, and whatever else is moving gets drawn between two pieces of it.
 */
export function whenStill(run: () => void): () => void {
  let id = window.requestAnimationFrame(function check() {
    if (performance.now() - movedAt > STILL_AFTER_MS) {
      workedAt = performance.now();
      run();
    } else id = window.requestAnimationFrame(check);
  });
  return () => window.cancelAnimationFrame(id);
}

/** Whether a slow frame may come from the work of `whenStill`, and not from what it drew. */
export const hasJustWorked = () => performance.now() - workedAt < WORK_ECHOES_MS;
