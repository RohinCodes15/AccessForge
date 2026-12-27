/** A story told by scrolling, as places down the page in pixels. */
export type Story = {
  /** Where it starts to play, and where it has played. */
  readonly from: number;
  readonly to: number;
  /** Where the last of its section can be seen. The page comes to rest there. */
  readonly end: number;
  /** How long it takes to play. */
  readonly seconds: number;
};
/** One movement of the page that nothing but a key, a press or a jump ends. */
export type Step = {
  readonly goal: number;
  readonly seconds: number;
  /** The share of the way covered after this share of the time. */
  readonly easing: (time: number) => number;
};
type Leg = {
  readonly way: number;
  readonly seconds: number;
  readonly at: (time: number) => number;
};

/** This close to a place the page is there. */
const THERE_PX = 40;
/** A story starts from this many windows away. From farther off, what comes before it is shown first. */
const REACH = 1.25;
/** A glide takes this long, and this much longer for each window it covers. */
const GLIDE_S = { least: 0.4, perWindow: 0.7 } as const;
/** The page rests this long at the start of a story, so that its heading can be read. */
const ARRIVES_S = 1;
/** Going back up does not play a story backwards at its own pace. */
const REWIND_S = 1.5;

/** Covers the way smoothly from a speed, in pixels a second, to a stop. It never turns around. */
function glide(way: number, height: number, speed = 0): Leg {
  const seconds = way > 0 ? GLIDE_S.least + (GLIDE_S.perWindow * way) / height : 0;
  const start = Math.min(speed * seconds, way);
  return {
    way,
    seconds,
    at: (t) => way * (3 * t ** 2 - 2 * t ** 3) + start * (t - 2 * t ** 2 + t ** 3),
  };
}

/** One leg after the other, as a single step down the page. */
function join(at: number, legs: readonly Leg[]): Step {
  const seconds = legs.reduce((sum, leg) => sum + leg.seconds, 0);
  const way = legs.reduce((sum, leg) => sum + leg.way, 0);
  const easing = (time: number) => {
    let left = time * seconds;
    let covered = 0;
    for (const leg of legs) {
      if (left < leg.seconds) return (covered + leg.at(left / leg.seconds)) / way;
      left -= leg.seconds;
      covered += leg.way;
    }
    return 1;
  };
  return { goal: at + way, seconds, easing };
}

/** Goes to the story, plays what is left of it, and shows the last of its section. */
function playStory(at: number, { from, to, end, seconds }: Story, height: number): Step {
  const speed = (to - from) / seconds;
  const start = Math.max(at, from);
  const left = Math.max(0, to - start);
  return join(at, [
    glide(start - at, height),
    { way: 0, seconds: start > at + THERE_PX ? ARRIVES_S : 0, at: () => 0 },
    { way: left, seconds: left / speed, at: (t) => left * t },
    glide(end - Math.max(start, to), height, left ? speed : 0),
  ]);
}

function glideTo(at: number, goal: number, height: number, seconds?: number): Step {
  const { at: covered, ...leg } = glide(Math.abs(goal - at), height);
  return { goal, seconds: seconds ?? leg.seconds, easing: (t) => covered(t) / leg.way };
}

/**
 * What one scroll from `at` does, or null where the page scrolls freely. One scroll plays a whole
 * story, the next one goes on to what follows it. A scroll that would run into a story from far off
 * stops where everything before the story has been seen.
 */
export function stepFrom(
  at: number,
  wanted: number,
  stories: readonly Story[],
  height: number,
): Step | null {
  const to = (goal: number, seconds?: number) => glideTo(at, goal, height, seconds);
  if (wanted > at) {
    const next = stories.find(({ end }) => end > at + THERE_PX);
    if (next && next.from - at <= REACH * height) return playStory(at, next, height);
    const left = stories.find(({ end }) => Math.abs(end + height / 2 - at) < height / 2 + THERE_PX);
    if (left && left.end + height > at + THERE_PX) return to(left.end + height);
    return next && wanted >= next.from - height ? to(next.from - height) : null;
  }
  const last = stories.findLast(({ from }) => from < at - THERE_PX);
  if (last && at - last.end <= REACH * height) return to(last.from, REWIND_S);
  const left = stories.find(({ from }) => Math.abs(from - height / 2 - at) < height / 2 + THERE_PX);
  if (left && left.from - height < at - THERE_PX) return to(left.from - height);
  return last && wanted <= last.end + height ? to(last.end + height) : null;
}
