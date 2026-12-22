import { describe, expect, test } from "vitest";
import { pushApart } from "./push-apart";

const GAP = 10;
const closest = (points: readonly { readonly x: number; readonly y: number }[]) =>
  Math.min(
    ...points.flatMap((a, index) =>
      points.slice(index + 1).map((b) => Math.hypot(a.x - b.x, a.y - b.y)),
    ),
  );

describe("pushApart", () => {
  test("moves two marks that touch the same distance away from each other", () => {
    // Arrange
    const marks = [
      { x: 0, y: 0 },
      { x: 4, y: 0 },
    ];

    // Act
    const [left, right] = pushApart(marks, GAP);

    // Assert
    expect(left!.x).toBeCloseTo(-3);
    expect(right!.x).toBeCloseTo(7);
  });

  test("clears a whole pile, even of marks in one place, and leaves the others where they are", () => {
    // Arrange
    const alone = { x: 200, y: 200 };
    const marks = [{ x: 0, y: 0 }, { x: 0, y: 0 }, { x: 3, y: 5 }, { x: -2, y: 6 }, alone];

    // Act
    const placed = pushApart(marks, GAP);

    // Assert
    expect(closest(placed)).toBeGreaterThan(GAP * 0.97);
    expect(placed.at(-1)).toEqual(alone);
  });
});
