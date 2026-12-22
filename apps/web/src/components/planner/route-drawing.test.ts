import type { MultiLineString } from "geojson";
import { describe, expect, it } from "vitest";
import { drawnTo, leftOf } from "./route-drawing";

// Two parts, 10 and 30 long, along the equator.
const ROUTE: MultiLineString = {
  type: "MultiLineString",
  coordinates: [
    [
      [0, 0],
      [10, 0],
    ],
    [
      [10, 0],
      [40, 0],
    ],
  ],
};
const spans = ({ coordinates }: MultiLineString) =>
  coordinates.map((part) => [part[0]![0], part.at(-1)![0]]);

describe("drawnTo", () => {
  it.each([
    [0, []],
    [0.25, [[0, 10]]],
    [
      0.5,
      [
        [0, 10],
        [10, 20],
      ],
    ],
    [
      1,
      [
        [0, 10],
        [10, 40],
      ],
    ],
  ])("draws %s of the route by length", (share, expected) => {
    expect(spans(drawnTo(ROUTE, share))).toEqual(expected);
  });
});

describe("leftOf", () => {
  const screenX = (position: readonly number[]) => position[0]! * 10;

  it("cuts the route at the line and keeps what is left of it", () => {
    expect(spans(leftOf(ROUTE, 250, screenX))).toEqual([
      [0, 10],
      [10, 25],
    ]);
  });

  it("cuts a leg that runs right to left on its near side", () => {
    const back: MultiLineString = {
      type: "MultiLineString",
      coordinates: [
        [
          [40, 0],
          [0, 0],
        ],
      ],
    };

    expect(spans(leftOf(back, 100, screenX))).toEqual([[10, 0]]);
  });

  it("keeps nothing at the left edge and everything at the right", () => {
    expect(leftOf(ROUTE, -1, screenX).coordinates).toEqual([]);
    expect(spans(leftOf(ROUTE, 400, screenX))).toEqual(spans(ROUTE));
  });
});
