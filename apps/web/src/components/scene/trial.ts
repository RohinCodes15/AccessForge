import { hasJustWorked } from "@/lib/webgl";

const SLOW_FRAME_MS = 45;
const FRAMES_TO_JUDGE = 45;
const STALL_MS = 250;
/** By now even a very slow computer has shown how it copes. */
const LONGEST_TRIAL_MS = 2200;

/** Watches how long frames take, and says once the computer has proved too slow for the scene. */
export function createTrial() {
  let judged = 0;
  let slowness = 0;
  const reset = () => {
    judged = 0;
    slowness = 0;
  };
  return {
    reset,
    isTooSlow(elapsed: number): boolean {
      // While another scene is being built, a slow frame says nothing about this one.
      if (hasJustWorked()) return false;
      judged += 1;
      // One long stall (a page still loading, a shader being built) must not decide it alone.
      slowness += Math.min(elapsed, STALL_MS);
      if (judged < FRAMES_TO_JUDGE && slowness < LONGEST_TRIAL_MS) return false;
      const isSlow = slowness / judged > SLOW_FRAME_MS;
      reset();
      return isSlow;
    },
  };
}
