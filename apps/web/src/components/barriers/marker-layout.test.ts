import { describe, expect, it } from "vitest";
import { CITY_BARRIERS } from "@/test/city-barriers";
import { MARKER_GAP_PX, SPREAD_ZOOM, isGroupingAt, layoutMarkers } from "./marker-layout";

const NONE = new Set<string>();
const at = (id: string, x: number, y: number) => ({ id, x, y });

function closestPx(points: ReturnType<typeof at>[], pinned = NONE): number {
  const byId = new Map(points.map((point) => [point.id, point]));
  const placed = layoutMarkers(points, pinned, false).map(({ ids, offset }) => {
    const point = byId.get(ids[0]!)!;
    return [point.x + offset[0], point.y + offset[1]] as const;
  });
  // Sorted from left to right, so the search can stop once the rest is too far right to matter.
  const sorted = placed.toSorted((a, b) => a[0] - b[0]);
  let closest = Infinity;
  sorted.forEach(([x, y], i) => {
    for (let j = i + 1; j < sorted.length && sorted[j]![0] - x < closest; j += 1)
      closest = Math.min(closest, Math.hypot(sorted[j]![0] - x, sorted[j]![1] - y));
  });
  return closest;
}

describe("isGroupingAt", () => {
  it("gives each barrier its own marker up close, unless a crowd is in view", () => {
    expect(isGroupingAt(SPREAD_ZOOM - 1, 5)).toBe(true);
    expect(isGroupingAt(SPREAD_ZOOM, 56)).toBe(false);
    expect(isGroupingAt(SPREAD_ZOOM, 500)).toBe(true);
  });
});

describe("layoutMarkers", () => {
  it("groups markers that would overlap and leaves distant ones alone", () => {
    const groups = layoutMarkers([at("a", 0, 0), at("b", 10, 0), at("c", 300, 0)], NONE, true);

    expect(groups.map((group) => group.ids)).toEqual([["a", "b"], ["c"]]);
    expect(groups[1]!.offset).toEqual([0, 0]);
  });

  it("never groups or moves the selected marker", () => {
    const groups = layoutMarkers(
      [at("a", 0, 0), at("b", 5, 0), at("c", 8, 0)],
      new Set(["b"]),
      true,
    );

    expect(groups[0]).toEqual({ ids: ["b"], offset: [0, 0] });
    expect(groups[1]!.ids).toEqual(["a", "c"]);
    expect(Math.hypot(...groups[1]!.offset)).toBeGreaterThan(MARKER_GAP_PX / 2);
  });

  it("spreads markers at the very same spot when grouping is off", () => {
    const points = ["a", "b", "c", "d"].map((id) => at(id, 50, 50));

    expect(closestPx(points)).toBeGreaterThanOrEqual(MARKER_GAP_PX - 1);
  });

  // Every city's real barriers at the zoom where grouping stops (about 0.4 m per pixel).
  it.each(Object.keys(CITY_BARRIERS))("separates every imported barrier in %s", (slug) => {
    const pixelsPerDegree = 111_320 / 0.4;
    const points = CITY_BARRIERS[slug]!.map(({ id, location }) =>
      at(id, location.lng * pixelsPerDegree * 0.7, -location.lat * pixelsPerDegree),
    );

    // Markers are 40 px wide, so centres this far apart never cover each other.
    expect(closestPx(points)).toBeGreaterThan(44);
  });
});
