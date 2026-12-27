import { expect, test } from "vitest";
import type { TripAnalysis } from "@/lib/trips-api";
import { laneRepaired, laneToday } from "./unlock-lanes";

const crossing = (node_id: string) => ({
  node_id,
  barrier_ids: [],
  alone_reachable: false,
  location: "",
});
const analysis: TripAnalysis = {
  baseline_reachable: false,
  combined_reachable: true,
  length_m: 400,
  edge_ids: [],
  crossings: [crossing("a"), crossing("b"), crossing("c")],
  coverage_gap_edge_ids: [],
  attribution: [],
  coverage_note: "",
};

test("today the traveler stops at the first listed crossing", () => {
  const lane = laneToday(analysis);
  expect(lane.end).toBe("blocked");
  expect(lane.reach).toBe(lane.marks[0].at);
  // The service walks the path from its start, so the first one listed is the first one met.
  expect(lane.isOrdered).toBe(true);
  expect(lane.marks.map(({ id, kind }) => [id, kind])).toEqual([
    ["a", "blocking"],
    ["b", "blocking"],
    ["c", "blocking"],
  ]);
});

test("a trip that is open today has nothing in the way", () => {
  expect(laneToday({ ...analysis, baseline_reachable: true })).toMatchObject({
    end: "arrives",
    reach: 1,
    marks: [],
  });
});

test("repairs that are not enough leave the traveler past them and short of the end", () => {
  const lane = laneRepaired({ ...analysis, combined_reachable: false });
  expect(lane.end).toBe("blocked");
  expect(lane.reach).toBeLessThan(1);
  for (const mark of lane.marks) expect(mark.at).toBeLessThan(lane.reach);
});
