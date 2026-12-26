import Lenis from "lenis";
import { stepFrom, type Story } from "./pace";

/** The share of the way left that the page covers in each 60th of a second. */
const EASE = 0.1;
/** The browser may round where the page stands. Farther off than this, something else moved it. */
const ROUNDING_PX = 2;
/** What is left of a flick that has played a story does nothing for this long. */
const HOLD_MS = 2_000;
/** Between two flicks the wheel stands still for longer than this. */
const PAUSE_MS = 150;
/** A flick only fades out. When the wheel turns this much harder again, it is another one. */
const PUSH = { times: 1.5, px: 10 } as const;
/** Fingers that come to rest on a trackpad may move it this much. */
const NUDGE_PX = 8;

/**
 * The stories on this page. Each carries `data-paced`, the seconds it takes to play. It plays while
 * it fills the window: from its top at the top of the window to its bottom at the bottom.
 */
function findStories(): Story[] {
  const { scrollY, innerHeight } = window;
  return (
    [...document.querySelectorAll<HTMLElement>("[data-paced]")]
      .map((story) => {
        const { top, bottom } = story.getBoundingClientRect();
        const section = (story.closest("section") ?? story).getBoundingClientRect();
        return {
          from: scrollY + top,
          to: scrollY + bottom - innerHeight,
          end: scrollY + section.bottom - innerHeight,
          seconds: Number(story.dataset.paced),
        };
      })
      // Next keeps a page that was left, hidden, and there is nothing to scroll through in a short one.
      .filter(({ from, to }) => to > from)
  );
}

/**
 * Tells flicks apart, by the time each event was sent at: a busy page gets to them late, and would
 * take one flick for two.
 */
function createFlicks() {
  let last = { at: -Infinity, deltaY: 0 };
  let moved = 0;
  let restedAt: number | null = null;
  let isHeld = false;
  return {
    /** Whether the page takes no notice of this turn, because it plays or has just played a story. */
    holds(now: number, deltaY: number, isPlaying: boolean): boolean {
      const size = Math.abs(deltaY);
      const isPaused = now - last.at > PAUSE_MS;
      const isTurned = deltaY * last.deltaY < 0 && size >= NUDGE_PX;
      const isPushed = size > Math.abs(last.deltaY) * PUSH.times + PUSH.px;
      last = { at: now, deltaY };
      restedAt = isPlaying ? null : (restedAt ?? now);
      const isOver = isPaused || isTurned || isPushed || now - (restedAt ?? now) > HOLD_MS;
      isHeld = isPlaying || (isHeld && !isOver);
      if (isHeld) moved = 0;
      else moved = isPaused || isTurned ? deltaY : moved + deltaY;
      return isHeld;
    },
    /** Whether the wheel has turned far enough to mean it. */
    isMeant: () => Math.abs(moved) >= NUDGE_PX,
  };
}

/** Makes the wheel and the trackpad glide down the page. Returns what ends that again. */
export function startGlide(): () => void {
  const flicks = createFlicks();
  /** The page was last moved by a step, and not freely. */
  let isStep = false;
  const lenis = new Lenis({
    autoRaf: true,
    lerp: EASE,
    allowNestedScroll: true,
    prevent: ({ nodeName }) => nodeName === "DIALOG",
    virtualScroll(data) {
      const { deltaX, deltaY, event } = data;
      // A swipe sideways goes back a page, a pinch zooms, and fingers scroll smoothly by themselves.
      if (event.type !== "wheel" || event.ctrlKey || Math.abs(deltaX) >= Math.abs(deltaY))
        return false;
      const { animatedScroll: at, targetScroll, isScrolling } = lenis;
      // While it is locked, the library keeps the wheel from the page, though not from a dialog.
      lenis.lock();
      if (flicks.holds(event.timeStamp, deltaY, isStep && isScrolling === "smooth")) return true;
      const wanted = targetScroll + deltaY;
      const step = stepFrom(at, wanted, findStories(), window.innerHeight);
      if (step && !flicks.isMeant()) return true;
      lenis.unlock();
      isStep = step !== null;
      if (step) data.deltaY = step.goal - targetScroll;
      Object.assign(lenis.options, { duration: step?.seconds, easing: step?.easing });
      return true;
    },
  });
  // A key, a press or a jump has the last word, and not the rest of a glide.
  const end = () => {
    isStep = false;
    lenis.reset();
  };
  const giveWay = () => {
    if (Math.abs(window.scrollY - lenis.animatedScroll) > ROUNDING_PX) end();
  };
  window.addEventListener("pointerdown", end);
  window.addEventListener("keydown", end);
  window.addEventListener("scroll", giveWay);
  return () => {
    window.removeEventListener("pointerdown", end);
    window.removeEventListener("keydown", end);
    window.removeEventListener("scroll", giveWay);
    lenis.destroy();
  };
}
