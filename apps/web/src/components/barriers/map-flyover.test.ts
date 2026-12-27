import { describe, expect, it } from "vitest";
import { FLYOVER_MAX_PITCH, riseAt, steepestAt } from "./map-flyover";
import { MARKER_PX, markerSize } from "./marker-layout";

describe("how the map changes with the zoom", () => {
  it("lies flatter from far off and never past the camera's cap", () => {
    expect(steepestAt(10)).toBe(steepestAt(11.5));
    expect(steepestAt(13)).toBeGreaterThan(steepestAt(11.5));
    expect(steepestAt(19)).toBe(FLYOVER_MAX_PITCH);
  });

  it("raises the buildings from flat to full height", () => {
    expect(riseAt(10)).toBe(0);
    expect(riseAt(20)).toBe(1);
  });
});

describe("markerSize", () => {
  it("makes a group wider the more barriers it holds", () => {
    const sizes = [2, 5, 10, 25, 100].map(markerSize);
    expect(sizes).toEqual(sizes.toSorted((a, b) => a - b));
    expect(new Set(sizes).size).toBe(sizes.length);
  });

  it("keeps one barrier at the marker's own width", () => {
    expect(markerSize(1)).toBe(MARKER_PX);
  });
});
