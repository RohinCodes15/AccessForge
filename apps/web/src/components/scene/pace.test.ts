import { describe, expect, it } from "vitest";
import { createPace } from "./pace";

const skipped = (frames: readonly number[]) => {
  const pace = createPace();
  return frames.map((elapsed) => pace.givesWay(elapsed));
};

describe("createPace", () => {
  it("draws every frame while they come on time", () => {
    expect(skipped([16, 17, 16, 18, 16])).toEqual([false, false, false, false, false]);
  });

  it("skips one frame after a late one, and never two in a row", () => {
    expect(skipped([16, 40, 40, 40, 16])).toEqual([false, true, false, true, false]);
  });

  it("gets used to a screen that is slower from now on", () => {
    const frames = [...Array<number>(10).fill(16), ...Array<number>(120).fill(33)];
    expect(skipped(frames).slice(-20)).not.toContain(true);
  });
});
