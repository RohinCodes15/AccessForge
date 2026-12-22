import { describe, expect, it } from "vitest";
import { CITY_BARRIERS } from "@/lib/city-barriers";
import { MARKER_GAP_PX, layoutMarkers } from "./marker-layout";

const NONE = new Set<string>();
const at = (id: string, x: number, y: number) => ({ id, x, y });

function closestPx(points: ReturnType<typeof at>[], pinned = NONE): number {
  const byId = new Map(points.map((point) => [point.id, point]));
  const placed = layoutMarkers(points, pinned, false).map(({ ids, offset }) => {
    const point = byId.get(ids[0]!)!;
    return [point.x + offset[0], point.y + offset[1]] as const;
  });
  let min = Infinity;
  for (let i = 0; i < placed.length; i += 1) {
    const [ax, ay] = placed[i]!;
    for (let j = i + 1; j < placed.length; j += 1) {
      const [bx, by] = placed[j]!;
      const distance = Math.hypot(ax - bx, ay - by);
      if (distance < min) min = distance;
    }
  }
  return min;
}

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

  // Sample of real barriers at street zoom (about 0.4 m per pixel).
  it.each(Object.keys(CITY_BARRIERS))("separates imported barriers in %s", (slug) => {
    const pixelsPerDegree = 111_320 / 0.4;
    const points = CITY_BARRIERS[slug]!.slice(0, 120).map(({ id, location }) =>
      at(id, location.lng * pixelsPerDegree * 0.7, -location.lat * pixelsPerDegree),
    );

    // Markers are 40 px wide, so centres this far apart never cover each other.
    expect(closestPx(points)).toBeGreaterThan(44);
  });
});
