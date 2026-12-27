import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { recommended } from "@/lib/planning-api";
import { savedPlan, type SavedPlans } from "@/lib/saved-plans";
import { planFor } from "@/test/city-plan";
import {
  costText,
  FRAME,
  markerFoot,
  noRepairReason,
  resultKey,
  ROOMY_COUNT,
  shownRepairs,
  SPOTS,
  TARGET_SHARE,
} from "./intersection";

const seattle = JSON.parse(readFileSync("public/plans/seattle.json", "utf8")) as SavedPlans;

/** The smallest gap between any two markers, as a share of the drawing's width. */
function closest(count: number): number {
  const feet = SPOTS.slice(0, count).map(markerFoot);
  const gaps = feet.flatMap(([x, y], index) =>
    feet.slice(index + 1).map(([otherX, otherY]) => Math.hypot(x - otherX, y - otherY)),
  );
  return Math.min(...gaps) / FRAME.width;
}

describe("the places on the intersection", () => {
  it("keeps the markers' targets from touching", () => {
    expect(closest(ROOMY_COUNT)).toBeGreaterThanOrEqual(TARGET_SHARE.roomy);
    expect(closest(SPOTS.length)).toBeGreaterThanOrEqual(TARGET_SHARE.crowded);
  });

  it("gives every selected repair its own place and its barrier's type", () => {
    const plan = savedPlan(seattle, 50_000);

    const shown = shownRepairs(plan);

    expect(shown.map(({ id }) => id)).toEqual(recommended(plan).selected_repair_ids);
    expect(new Set(shown.map(({ spot }) => spot)).size).toBe(shown.length);
    expect(new Set(shown.map(({ type }) => type))).toEqual(
      new Set(["missing_curb_ramp", "obstruction"]),
    );
  });

  it("draws no more repairs than there are places", () => {
    const plan = savedPlan(seattle, 50_000);
    const ids = plan.network.repairs.map(({ id }) => id);

    const shown = shownRepairs({
      ...plan,
      plans: [{ ...recommended(plan), selected_repair_ids: ids }],
    });

    expect(ids.length).toBeGreaterThan(SPOTS.length);
    expect(shown).toHaveLength(SPOTS.length);
  });
});

describe("resultKey", () => {
  it("is the same for the same result and new for every budget", () => {
    expect(resultKey(planFor(5000))).toBe(resultKey(planFor(5000)));
    expect(resultKey(planFor(5250))).not.toBe(resultKey(planFor(5000)));
  });
});

describe("noRepairReason", () => {
  const withProof = (dollars: number, isProven: boolean) => {
    const plan = planFor(0);
    return {
      ...plan,
      budget: dollars,
      plans: [{ ...plan.plans[0]!, optimality_proven: isProven }],
    };
  };

  it("names the cheapest repair when the budget does not reach it", () => {
    expect(noRepairReason(planFor(1000))).toBe(
      "The cheapest repair here typically costs $4,436, more than the $1,000 budget.",
    );
  });

  it("rules out every combination only when the planner checked them all", () => {
    expect(noRepairReason(withProof(5000, true))).toMatch(/^No combination of repairs/);
    expect(noRepairReason(withProof(5000, false))).toMatch(/did not check every combination/);
  });

  it("says when there is nothing to choose from", () => {
    const plan = planFor(0);
    expect(noRepairReason({ ...plan, network: { ...plan.network, repairs: [] } })).toMatch(
      /no priced repair/,
    );
  });
});

describe("costText", () => {
  it("gives the range only where the plan has one", () => {
    const { network } = planFor(5000);
    const exact = {
      ...network,
      repairs: network.repairs.map((item) => ({ ...item, cost_low: null, cost_high: null })),
    };

    expect(costText(network, "r0")).toBe("$4,436, range $2,200 to $25,000");
    expect(costText(exact, "r0")).toBe("$4,436");
  });
});
