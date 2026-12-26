import { describe, expect, it } from "vitest";
import corridorRoute from "@/test/corridor-route.json";
import type { RouteAnalysis } from "@/lib/routing-api";
import { tripLane } from "./trip-lane";

const route = corridorRoute as RouteAnalysis;
const NONE = new Set<string>();
const BOTH = new Set(["b0", "b1"]);

describe("tripLane", () => {
  it("stops at the first of two barriers before any repair", () => {
    expect(tripLane(route, route.current, NONE)).toEqual({
      length: 1,
      reach: 1 / 3,
      end: "blocked",
      marks: [
        { id: "b0", type: "step", at: 1 / 3, kind: "blocking" },
        { id: "b1", type: "step", at: 2 / 3, kind: "blocking" },
      ],
      isOrdered: true,
    });
  });

  it("meets the barriers in the order of the way, not of the service's list", () => {
    const shuffled = { ...route, affecting_barriers: route.affecting_barriers.toReversed() };

    const lane = tripLane(shuffled, shuffled.current, NONE);

    expect(lane.marks.map(({ id }) => id)).toEqual(["b0", "b1"]);
    expect(lane.isOrdered).toBe(true);
  });

  it("claims no order when the repaired route goes another way", () => {
    const elsewhere = { ...route.after_repairs, edge_ids: ["e9"], node_ids: ["a", "z", "c"] };
    const around = { ...route, after_repairs: elsewhere };

    expect(tripLane(around, around.current, NONE).isOrdered).toBe(false);
  });

  it("arrives past two repaired barriers, in the order they are passed", () => {
    const lane = tripLane(route, route.after_repairs, BOTH);

    expect(lane.end).toBe("arrives");
    expect(lane.reach).toBe(1);
    expect(lane.marks.map(({ id, kind }) => [id, kind])).toEqual([
      ["b0", "repaired"],
      ["b1", "repaired"],
    ]);
  });

  it("gets as far as the second barrier when only the first is repaired", () => {
    const lane = tripLane(route, route.current, new Set(["b0"]));

    expect(lane.reach).toBeCloseTo(2 / 3);
    expect(lane.marks[0]!.kind).toBe("repaired");
  });

  it("runs out before the end when the trip is only too long", () => {
    const tooLong = { ...route.current, reason: "distance_or_disconnected" as const };

    const lane = tripLane(route, tooLong, NONE);

    expect(lane.end).toBe("out of range");
    expect(lane.reach).toBeLessThan(1);
    expect(lane.marks).toEqual([]);
  });

  it("draws a detour longer than the direct route", () => {
    const detour = { ...route.after_repairs, distance_m: 200 };
    const both = { ...route, current: detour };

    expect(tripLane(both, both.current, NONE).length).toBe(1);
    expect(tripLane(both, both.after_repairs, BOTH).length).toBe(0.25);
  });

  it("does not claim arrival when an unverified barrier may be in the way", () => {
    const unsure = {
      ...route.after_repairs,
      status: "uncertain" as const,
      barriers_on_route: [route.affecting_barriers[0]!],
    };

    const lane = tripLane(route, unsure, NONE);

    expect(lane.end).toBe("unsure");
    expect(lane.marks).toEqual([{ id: "b0", type: "step", at: 0.5, kind: "blocking" }]);
  });
});
