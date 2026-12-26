import { describe, expect, it } from "vitest";
import { BLOCKED_AT, HOME, LEG_STARTS, LIBRARY, STORY_BARRIERS } from "./block-story";
import { CURB, heightAt, poseAt, RAMPS } from "./story-path";

const SAMPLES = 600;
const trip = Array.from({ length: SAMPLES + 1 }, (_, index) => poseAt(index / SAMPLES));

describe("The way from home to the library", () => {
  it("puts a new ramp at each corner the story says has none", () => {
    for (const { id, x, y } of STORY_BARRIERS.filter(({ type }) => type === "missing_curb_ramp")) {
      const ramp = RAMPS.find((candidate) => candidate.id === id)!;
      expect(ramp.middle).toBe(ramp.axis === "x" ? y : x);
    }
  });

  it("is level on the sidewalk and a curb lower in the street", () => {
    expect(heightAt(HOME.x, HOME.y)).toBeCloseTo(0);
    expect(heightAt(LIBRARY.x, LIBRARY.y)).toBeCloseTo(0);
    expect(heightAt(180, 215)).toBe(-CURB);
    expect(heightAt(245, 150)).toBe(-CURB);
  });

  it("never asks the wheelchair to climb a curb", () => {
    const steps = trip.slice(1).map(({ height }, index) => Math.abs(height - trip[index]!.height));

    expect(Math.max(...steps)).toBeLessThan(CURB / 10);
  });

  it("leaves a full curb beside a ramp", () => {
    expect(heightAt(180, 262.5)).toBeLessThan(-CURB * 0.9);
    expect(heightAt(140, 262.5)).toBeCloseTo(0);
  });

  it("faces the way it goes, tips forward down a ramp and turns once at the corner", () => {
    expect(poseAt(BLOCKED_AT).heading).toBeCloseTo(Math.PI);
    expect(poseAt(LEG_STARTS[1]!).heading).toBeCloseTo((Math.PI * 3) / 4);
    expect(poseAt(1).heading).toBeCloseTo(Math.PI / 2);
    expect(Math.max(...trip.map(({ pitch }) => pitch))).toBeGreaterThan(0.1);
    expect(poseAt(0).pitch).toBeCloseTo(0);
  });
});
