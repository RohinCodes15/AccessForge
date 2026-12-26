import { describe, expect, it } from "vitest";
import { eveningWindow } from "./street-homes";

const PANES = Array.from({ length: 60 }, (_, pane) => pane);
const countLit = (share: number) =>
  PANES.filter((pane) => eveningWindow(2, pane, share) > 0.5).length;

describe("eveningWindow", () => {
  it("has some windows on from the start, brings on more, and leaves some dark", () => {
    const [first, halfway, last] = [0, 0.5, 1].map(countLit) as [number, number, number];

    expect(first).toBeGreaterThan(0);
    expect(halfway).toBeGreaterThan(first);
    expect(last).toBeGreaterThan(halfway);
    expect(last).toBeLessThan(PANES.length);
  });

  it("has every window fully on or off once the view has played", () => {
    const levels = new Set(PANES.map((pane) => eveningWindow(2, pane, 1)));

    expect(levels).toEqual(new Set([0, 0.9]));
  });
});
