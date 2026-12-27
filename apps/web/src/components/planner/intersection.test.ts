import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { recommended, type Plan } from "@/lib/planning-api";
import { savedPlan, type SavedPlans } from "@/lib/saved-plans";
import { planFor } from "@/test/city-plan";
import {
  costText,
  noRepairReason,
  resultKey,
  shownRepairs,
  SPOTS,
  targetShare,
  TRIP_SPOTS,
  tripOf,
} from "./intersection";

const seattle = JSON.parse(readFileSync("public/plans/seattle.json", "utf8")) as SavedPlans;

const selected = (plan: Plan) => shownRepairs(plan).filter(({ isSelected }) => isSelected);
/** The same plan, with these repairs selected. */
const choosing = (plan: Plan, ids: readonly string[]): Plan => ({
  ...plan,
  plans: [{ ...recommended(plan), selected_repair_ids: ids }],
});

describe("the places on the intersection", () => {
  it("makes targets smaller only where markers stand close together", () => {
    // 24 pixels, the least a target may be, on the 350 pixels a 320 pixel phone draws it at.
    expect(targetShare(SPOTS)).toBeGreaterThanOrEqual(24 / 350);
    expect(targetShare(SPOTS.slice(0, 1))).toBe(0.145);
    // 44 pixels for a finger, on the 435 pixels a 390 pixel phone draws two of them at.
    expect(targetShare(SPOTS.slice(0, 2))).toBeGreaterThanOrEqual(44 / 435);
  });

  it("gives every selected repair its own place and its barrier's type", () => {
    const plan = savedPlan(seattle, 50_000);

    const shown = selected(plan);

    expect(shown.map(({ id }) => id)).toEqual(recommended(plan).selected_repair_ids);
    expect(new Set(shown.map(({ spot }) => spot)).size).toBe(shown.length);
    expect(new Set(shown.map(({ type }) => type))).toEqual(
      new Set(["missing_curb_ramp", "obstruction"]),
    );
  });

  it("draws no more repairs than there are places", () => {
    const plan = savedPlan(seattle, 50_000);
    const ids = plan.network.repairs.map(({ id }) => id);

    const shown = shownRepairs(choosing(plan, ids));

    expect(ids.length).toBeGreaterThan(SPOTS.length);
    expect(shown).toHaveLength(SPOTS.length);
  });

  it("puts the first selected ramp on the way, and nothing that is left undone", () => {
    const shown = shownRepairs(savedPlan(seattle, 5000));

    const onTheWay = shown.filter(({ spot }) => Object.values(TRIP_SPOTS).includes(spot as never));
    expect(onTheWay.length).toBeGreaterThan(0);
    expect(onTheWay.every(({ isSelected }) => isSelected)).toBe(true);
    expect(shown.some(({ isSelected }) => !isSelected)).toBe(true);
  });

  it("leaves a barrier on the way when the budget repairs nothing", () => {
    const shown = shownRepairs(savedPlan(seattle, 0));

    expect(shown.some(({ spot }) => spot === TRIP_SPOTS.curb)).toBe(true);
    expect(shown.every(({ isSelected }) => !isSelected)).toBe(true);
  });
});

describe("tripOf", () => {
  it("goes no farther than the plan models", () => {
    expect(tripOf(savedPlan(seattle, 0))).toBe("none");
    // It opens wheelchair trips, but none to a clinic.
    expect(tripOf(savedPlan(seattle, 1000))).toBe("across");
    expect(tripOf(savedPlan(seattle, 10_000))).toBe("clinic");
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
