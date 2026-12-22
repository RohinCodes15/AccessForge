import { expect, test } from "vitest";
import { spreadOut } from "./spread-out";

test("keeps the first of any points that stand too close together", () => {
  expect(
    spreadOut(
      [
        [0, 0],
        [3, 4],
        [10, 0],
        [10, 9],
      ],
      6,
    ),
  ).toEqual([
    [0, 0],
    [10, 0],
    [10, 9],
  ]);
});
