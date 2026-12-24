/** The repair comes up out of the ground, takes the barrier's place, and settles. */
export const RISE_MS = 350;
export const SETTLE_MS = 150;

const PLAY_MS = RISE_MS + SETTLE_MS;
const SWAP = RISE_MS / PLAY_MS;
/** In units of the drawing: how deep a repair starts, and how far it overshoots. */
const DEPTH = 34;
const OVERSHOOT = 7;

/**
 * Plays every repair in the drawing once and returns how to stop. The drawing itself already shows
 * the end, so stopping early, at any moment, leaves the finished picture.
 */
export function playRepairs(drawing: Element): () => void {
  const play = (part: string, frames: Keyframe[]) =>
    [...drawing.querySelectorAll(`[data-part="${part}"]`)].map((element) =>
      element.animate(frames, PLAY_MS),
    );
  const running = [
    ...play("repair", [
      { transform: `translateY(${DEPTH}px)`, easing: "cubic-bezier(0.2, 0.7, 0.3, 1)" },
      { transform: `translateY(${-OVERSHOOT}px)`, offset: SWAP, easing: "ease-in" },
      { transform: "translateY(0)" },
    ]),
    ...play("barrier", [
      { opacity: 1, easing: "step-end" },
      { opacity: 0, offset: SWAP },
      { opacity: 0 },
    ]),
  ];
  return () => running.forEach((animation) => animation.cancel());
}
