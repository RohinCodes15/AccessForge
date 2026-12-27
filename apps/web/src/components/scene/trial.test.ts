import { afterEach, describe, expect, it, vi } from "vitest";
import { whenStill } from "@/lib/webgl";
import { createTrial } from "./trial";

/** Whether a computer whose frames take this long is found too slow at any of them. */
const isFoundSlow = (frames: readonly number[]) => {
  const trial = createTrial();
  return frames.some((elapsed) => trial.isTooSlow(elapsed));
};
const frames = (count: number, elapsed: number) => Array<number>(count).fill(elapsed);

afterEach(() => vi.restoreAllMocks());

describe("createTrial", () => {
  it("lets a computer that keeps up carry on after one long stall", () => {
    expect(isFoundSlow([...frames(10, 16), 3000, ...frames(200, 16)])).toBe(false);
  });

  it("finds a computer that is slow at every frame, and a very slow one within ten frames", () => {
    expect(isFoundSlow(frames(45, 60))).toBe(true);
    expect(isFoundSlow(frames(10, 900))).toBe(true);
  });

  it("does not hold it against a scene that another one is being built", async () => {
    await new Promise<void>(whenStill);
    expect(isFoundSlow(frames(100, 200))).toBe(false);

    const later = performance.now() + 5000;
    vi.spyOn(performance, "now").mockReturnValue(later);
    expect(isFoundSlow(frames(100, 200))).toBe(true);
  });

  it("starts afresh after a reset", () => {
    const trial = createTrial();
    frames(8, 900).forEach((elapsed) => trial.isTooSlow(elapsed));

    trial.reset();

    expect(trial.isTooSlow(900)).toBe(false);
  });
});
