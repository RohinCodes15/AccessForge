import { describe, expect, test } from "vitest";
import { boxFaces, project, shape, windows, type Box } from "./iso";

const BOX: Box = { x: 0, y: 0, width: 34, depth: 20, height: 45 };

describe("the isometric corner", () => {
  test("runs x down to the right, y down to the left and z straight up", () => {
    expect(project(100, 0)).toEqual([86.6, 44]);
    expect(project(0, 100)).toEqual([-86.6, 44]);
    expect(project(0, 0, 30)).toEqual([0, -30]);
  });

  test("closes every shape", () => {
    expect(shape([0, 0, 0], [100, 0, 0], [100, 0, 30])).toBe("M0 0L86.6 44L86.6 14z");
  });

  test("puts the roof of a box at its full height, on top of its base", () => {
    expect(boxFaces(BOX).roof).toMatch(/^M0 -45L/);
    expect(boxFaces(BOX, -5).roof).toMatch(/^M0 -40L/);
  });

  test("gives both walls the windows that fit, storey by storey", () => {
    // Two storeys; two windows across the 34 wide wall and one across the 20 deep one.
    expect(windows(BOX)).toHaveLength(2 * (2 + 1));
  });
});
