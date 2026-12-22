import { describe, expect, it } from "vitest";
import costs from "../../../../../data/costs/repair_costs.json";
import {
  HOME,
  LIBRARY,
  STAGE_COUNT,
  STORY_COST,
  UNIT_COSTS,
  dollars,
  positionAt,
  snap,
  stageProgress,
  turn,
} from "./block-story";

describe("The repair story", () => {
  it("uses the typical unit costs the planner uses", () => {
    expect(UNIT_COSTS.curb_ramp).toBe(costs.items.curb_ramp.typical);
    expect(UNIT_COSTS.trip_hazard_fix).toBe(costs.items.trip_hazard_fix.typical);
    expect(dollars(STORY_COST)).toBe("$8,971");
  });

  it("plays each stage to its end before the next begins", () => {
    for (let stage = 1; stage < STAGE_COUNT; stage += 1) {
      const start = stage / STAGE_COUNT;
      expect(stageProgress(start, stage - 1)).toBe(1);
      expect(stageProgress(start, stage)).toBeCloseTo(0);
    }
  });

  it("walks from home to the library", () => {
    expect(positionAt(0)).toEqual(HOME);
    expect(positionAt(1)).toEqual(LIBRARY);
    expect(positionAt(2)).toEqual(LIBRARY);
  });

  it("starts and ends a snap exactly, going past the end on the way", () => {
    expect(snap(0)).toBeCloseTo(0);
    expect(snap(1)).toBe(1);
    expect(snap(0.7)).toBeGreaterThan(1);
  });

  it("gives items their turns one after another", () => {
    expect([0, 1, 2].map((index) => turn(0.5, index, 3))).toEqual([1, 0.5, 0]);
  });
});
