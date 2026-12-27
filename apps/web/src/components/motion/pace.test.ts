import { describe, expect, it } from "vitest";
import { stepFrom, type Step, type Story } from "./pace";

const HEIGHT = 1000;
/** Two sections right after each other, and room to scroll freely around them. */
const FIRST: Story = { from: 5000, to: 8000, end: 8200, seconds: 10 };
const SECOND: Story = { from: 9200, to: 11200, end: 11200, seconds: 8 };
const from = (at: number, wanted: number) => stepFrom(at, wanted, [FIRST, SECOND], HEIGHT);
/** Where the page is after this many seconds of a step from `at`. */
const placeAfter = (at: number, { goal, seconds, easing }: Step, time: number) =>
  at + (goal - at) * easing(Math.min(1, time / seconds));

describe("What one scroll does", () => {
  it.each([
    ["plays a story that comes next, to the end of its section", 4000, 4010, 8200],
    ["plays what is left of a story that was stopped", 6000, 6010, 8200],
    ["goes on from the end of a story to the next one", 8200, 8210, 11200],
    ["leaves the last story behind", 11200, 11210, 12200],
    ["goes back to the start of a story from below", 12200, 12190, 9200],
    ["goes back to the start of a story from inside", 6000, 5990, 5000],
    ["goes back from the start of a story to the one before", 9200, 9190, 5000],
    ["leaves the first story behind on the way up", 5000, 4990, 4000],
    ["stops where all before the story has been seen", 3000, 4500, 4000],
    ["does the same on the way up", 13000, 11000, 12200],
  ])("%s", (_, at, wanted, goal) => {
    expect(from(at, wanted)?.goal).toBeCloseTo(goal);
  });

  it.each([
    ["far above a story", 1000, 2000],
    ["far below a story", 15000, 14000],
    ["away from the last story", 12200, 12300],
    ["away from the first story", 4000, 3900],
  ])("leaves the page to scroll freely %s", (_, at, wanted) => {
    expect(from(at, wanted)).toBeNull();
  });

  it("takes as long as the story asks for, between its start and its end", () => {
    const step = from(4000, 4010)!;
    const times = Array.from({ length: 2000 }, (_, index) => (index / 2000) * step.seconds);
    const within = times.filter((time) => {
      const place = placeAfter(4000, step, time);
      return place > FIRST.from + 1 && place <= FIRST.to;
    });

    expect(within.at(-1)! - within[0]!).toBeCloseTo(FIRST.seconds, 1);
  });

  it("rests at the start of a story for a second, unless it stands there already", () => {
    const step = from(4000, 4010)!;
    const times = Array.from({ length: 200 }, (_, index) => index / 20);
    const resting = times.filter((time) => Math.abs(placeAfter(4000, step, time) - 5000) < 1);

    expect(resting.length / 20).toBeCloseTo(1, 0);
    expect(placeAfter(5000, from(5000, 5010)!, 0.5)).toBeGreaterThan(5100);
  });

  it("takes only the rest of the time for the rest of a story", () => {
    const { seconds } = stepFrom(10200, 10210, [SECOND], HEIGHT)!;

    expect(seconds).toBeCloseTo(4);
  });

  it.each([
    [4000, 4010],
    [4950, 4960],
    [6000, 6010],
    [8100, 8110],
    [8200, 8210],
    [12200, 12190],
  ])("never turns around on the way from %i", (at, wanted) => {
    const { easing } = from(at, wanted)!;
    const shares = Array.from({ length: 501 }, (_, index) => easing(index / 500));

    expect(shares[0]).toBeCloseTo(0);
    expect(shares.at(-1)).toBeCloseTo(1);
    expect(shares).toEqual(shares.toSorted((a, b) => a - b));
  });
});
