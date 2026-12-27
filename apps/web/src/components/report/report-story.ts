import type { RepairStage } from "@/lib/repair-stage";

// What the block on "Track a report" plays: how a reported place got to where its report stands.
// It ends there, so it never shows more than the stored status says.

/** How far each thing in the picture has come, from 0 to 1. */
export type Story = {
  /** The block itself, rising into view. */
  readonly block: number;
  /** The reporter's pin: 0 is away, 1 waits over the place, 2 stands on it. */
  readonly pin: number;
  readonly mended: number;
  readonly truck: number;
  readonly cones: number;
  readonly lamp: number;
  /** The traveller's way past the place, and a wave at the end of it. */
  readonly ride: number;
};

export const BEGINNING: Story = {
  block: 0,
  pin: 0,
  mended: 0,
  truck: 0,
  cones: 0,
  lamp: 0,
  ride: 0,
};

/**
 * One thing happens after another, in this order. Each takes so many seconds for a step of 1. All
 * of it stays under 5 seconds, or it would need a button that stops it.
 */
const SECONDS: readonly (readonly [part: keyof Story, seconds: number])[] = [
  ["block", 0.6],
  ["pin", 0.45],
  ["mended", 1.4],
  ["truck", 0.6],
  ["cones", 0.7],
  ["lamp", 0.6],
  ["ride", 1.9],
];

export function goalOf({ crew, isRepaired, isChecked }: RepairStage): Story {
  const isOpen = Number(isRepaired && isChecked);
  return {
    block: 1,
    pin: isRepaired ? 0 : isChecked ? 2 : 1,
    mended: Number(isRepaired),
    truck: Number(crew === "coming"),
    cones: Number(crew === "leaving"),
    lamp: isOpen,
    ride: isOpen,
  };
}

/** A repair that is taken back is told backwards: the way closes before the barrier returns. */
const nextPart = (story: Story, goal: Story) =>
  (goal.mended < story.mended ? SECONDS.toReversed() : SECONDS).find(
    ([part]) => story[part] !== goal[part],
  );

export const isTold = (story: Story, goal: Story) => nextPart(story, goal) === undefined;

/** The story a moment later. */
export function tell(story: Story, goal: Story, seconds: number): Story {
  const next = nextPart(story, goal);
  if (!next) return story;
  const [part, length] = next;
  const step = seconds / length;
  const value =
    story[part] < goal[part]
      ? Math.min(goal[part], story[part] + step)
      : Math.max(goal[part], story[part] - step);
  return { ...story, [part]: value };
}
