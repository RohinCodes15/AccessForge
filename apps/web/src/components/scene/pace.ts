/** A frame that takes this many times as long as usual is late. */
const LATE = 1.4;
/** How fast a longer frame becomes the usual one, on a screen that is slower by nature. */
const GETS_USED_TO = 0.03;

/**
 * Lets a scene give way. While the page has work of its own its frames come late, and a scene that
 * draws in each of them makes that worse. So after a late frame it sits one out.
 */
export function createPace() {
  let usual = Infinity;
  let hasRested = false;
  return {
    /** Whether to skip this frame, which came `elapsed` milliseconds after the one before. */
    givesWay(elapsed: number): boolean {
      const isLate = elapsed > usual * LATE;
      usual = elapsed < usual ? elapsed : usual + (elapsed - usual) * GETS_USED_TO;
      hasRested = isLate && !hasRested;
      return hasRested;
    },
  };
}
