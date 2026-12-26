import { describe, expect, it } from "vitest";
import { rideWords } from "./ride-words";
import type { Lane, LaneMark } from "./trip-lane";

const mark = (id: string, kind: LaneMark["kind"], type = "obstruction"): LaneMark => ({
  id,
  type,
  kind,
  at: 0.5,
});
const lane = (end: Lane["end"], marks: readonly LaneMark[], isOrdered?: boolean): Lane => ({
  length: 1,
  reach: 1,
  end,
  marks,
  isOrdered,
});

describe("rideWords", () => {
  it("names what stops the traveler", () => {
    expect(rideWords(lane("blocked", [mark("a", "blocking")]))).toBe(
      "Obstruction stops this traveler.",
    );
    expect(rideWords(lane("blocked", []))).toBe("Recorded barriers block every path.");
  });

  it("claims a first barrier only when the order is known", () => {
    const two = [mark("a", "blocking"), mark("b", "blocking")];

    expect(rideWords(lane("blocked", two, true))).toContain("the first of 2");
    expect(rideWords(lane("blocked", two, false))).toContain("Their order is not known");
  });

  it("never says that an unverified way works", () => {
    expect(rideWords(lane("unsure", [mark("a", "passable", "steep_slope")]))).toBe(
      "Steep slope on this route. Whether this traveler gets past it is not verified.",
    );
    expect(rideWords(lane("unsure", []))).toContain("not verified");
  });

  it("counts the repairs on a way that opens", () => {
    expect(rideWords(lane("arrives", []))).toBe("This traveler gets through in the model.");
    expect(rideWords(lane("arrives", [mark("a", "repaired")]))).toContain("past one repair");
    expect(rideWords(lane("out of range", []))).toContain("distance limit");
  });
});
