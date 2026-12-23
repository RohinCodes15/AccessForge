import { describe, expect, it } from "vitest";
import { equityLevel } from "./equity";

describe("equityLevel", () => {
  it.each([
    [0, 1],
    [0.3499, 1],
    [0.35, 2],
    [0.5, 3],
    [0.55, 4],
    [0.65, 5],
    [1, 5],
  ])("puts a score of %f on step %i", (score, level) => {
    expect(equityLevel(score)).toBe(level);
  });
});
