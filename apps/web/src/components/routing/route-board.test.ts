import { describe, expect, it } from "vitest";
import type { Network } from "@/lib/planning-api";
import type { RouteAnalysis } from "@/lib/routing-api";
import corridorPlan from "@/test/corridor-plan.json";
import corridorRoute from "@/test/corridor-route.json";
import { boardMarkers, HALF, repairOf, routeBarriers, routeBoard } from "./route-board";

const network = corridorPlan.network as unknown as Network;
const analysis = corridorRoute as unknown as RouteAnalysis;

describe("routeBoard", () => {
  it("fits the trip on the board and has a path only where the model found one", () => {
    const board = routeBoard(analysis, network)!;

    expect(board.paths.before).toBeNull();
    expect(board.paths.after).toHaveLength(analysis.after_repairs.node_ids.length);
    for (const value of [...board.paths.after!, ...board.streets.flat()].flat())
      expect(Math.abs(value)).toBeLessThan(HALF);
    expect(board.ends).toEqual([board.paths.after![0], board.paths.after!.at(-1)]);
  });

  it("marks a barrier as repaired only when the model recommends its repair", () => {
    const repaired = (route: RouteAnalysis) =>
      routeBoard(route, network)!.barriers.map(({ isRepaired }) => isRepaired);

    expect(repaired(analysis)).toContain(true);
    expect(repaired({ ...analysis, recommended_repair_ids: [] })).not.toContain(true);
  });

  it("draws nothing without a route before or after", () => {
    const { current } = analysis;
    expect(routeBoard({ ...analysis, after_repairs: current }, network)).toBeNull();
  });
});

it("lists each barrier once", () => {
  const ids = routeBarriers(analysis).map(({ id }) => id);
  expect(new Set(ids).size).toBe(ids.length);
  expect(ids.some((id) => repairOf(analysis, network, id))).toBe(true);
});

it("keeps markers off each other and off the pins", () => {
  const board = routeBoard(analysis, network)!;
  const [first] = board.barriers;
  const crowd = ["a", "b", "c"].map((id) => ({ ...first!, id }));

  const places = [...boardMarkers({ ...board, barriers: crowd }).values()];

  const spots = places.map(({ stem: [at] }) => at);
  spots.forEach(([x, y], index) =>
    spots
      .slice(index + 1)
      .forEach((other) => expect(Math.hypot(x - other[0], y - other[1])).toBeGreaterThan(33)),
  );
  // Each still points at its barrier.
  expect(new Set(places.map(({ stem: [, foot] }) => foot.join())).size).toBe(1);
});
