import costs from "../../../../data/costs/repair_costs.json";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import dc from "../../public/plans/dc.json" with { type: "json" };
import fremont from "../../public/plans/fremont.json" with { type: "json" };
import seattle from "../../public/plans/seattle.json" with { type: "json" };
import { fetchPlan, formatNumber, recommended } from "./planning-api";
import { placesReconnected } from "./places-reconnected";
import { fetchRouteAnalysis } from "./routing-api";
import { tripEnds } from "./trips";
import { savedPlan, savedRouteAnalysis, savedStreetRoute, type SavedPlans } from "./saved-plans";

const FREMONT = fremont as unknown as SavedPlans;
const SEATTLE = seattle as unknown as SavedPlans;
const CITIES = [FREMONT, dc as unknown as SavedPlans, SEATTLE];
const PAIR_COST = 8872;
/** Edge lengths are saved to a tenth of a metre, so a long route may be off by a few of them. */
const ROUNDING_M = 5;
const signal = () => new AbortController().signal;
const sum = (values: readonly number[]) => values.reduce((total, value) => total + value, 0);

describe("the saved plans", () => {
  it("answer a budget with the dearest plan it pays for", () => {
    const poor = recommended(savedPlan(FREMONT, PAIR_COST - 1));
    const enough = recommended(savedPlan(FREMONT, PAIR_COST));

    expect(poor.selected_repair_ids).toEqual([]);
    expect(poor.delta_a).toBe(0);
    expect(enough.selected_repair_ids).toHaveLength(2);
    expect(enough.total_cost).toBe(PAIR_COST);
    expect(enough.accessibility_after).toBe(FREMONT.access_before + enough.delta_a);
  });

  it.each(CITIES.map((city) => [city.dataset, city] as const))(
    "recommend repairs in %s at $10,000, each with the sources of its own price",
    (_name, saved) => {
      const plan = savedPlan(saved, 10_000);
      const { selected_repair_ids: chosen } = recommended(plan);

      expect(chosen.length).toBeGreaterThan(0);
      for (const id of chosen) {
        const { cost, cost_sources } = plan.network.repairs.find((repair) => repair.id === id)!;
        const published = Object.values(costs.items)
          .filter((item) => item.typical === cost)
          .map((item) => item.source_name);
        expect(published).toContain(cost_sources!.find(({ tier }) => tier === "typical")?.name);
      }
    },
  );

  it("say which repairs only help together", () => {
    const [first, second] = recommended(savedPlan(FREMONT, PAIR_COST)).explanations;

    expect(first!.complementary_repair_ids).toEqual([second!.repair_id]);
    expect(second!.complementary_repair_ids).toEqual([first!.repair_id]);
  });

  it("call a repair stable only when it stays chosen at dearer prices too", () => {
    const isStable = (budget: number) =>
      recommended(savedPlan(FREMONT, budget)).explanations.map(
        (item) => item.stable_under_cost_perturbation,
      );

    expect(isStable(PAIR_COST)).toEqual([false, false]);
    expect(isStable(PAIR_COST * 1.31)).toEqual([true, true]);
  });

  it("open a place the pair of repairs reconnects", () => {
    const plan = savedPlan(FREMONT, PAIR_COST);

    const places = placesReconnected(plan.network, recommended(plan).selected_repair_ids);

    expect(places.length).toBeGreaterThan(0);
  });

  it.each(CITIES.map((city) => [city.dataset, city] as const))(
    "hold a connected route of the stated length for every saved trip in %s",
    (_name, saved) => {
      const { network, saved: note } = savedPlan(saved, PAIR_COST);
      const lengths = new Map(network.edges.map((edge) => [edge.id, edge.length_m]));

      expect(saved.trips).toHaveLength(
        note!.origin_ids.length * note!.destination_ids.length * network.profiles.length,
      );
      saved.trips.forEach(({ start, end, profile }) => {
        const trip = savedStreetRoute(saved, { start, end: `d${end}`, profile, budget: PAIR_COST });
        [trip.current, trip.after_repairs].forEach((route) => {
          const lines = route.geometry?.coordinates ?? [];
          lines.slice(1).forEach((line, index) => {
            expect(line[0]).toEqual(lines[index]!.at(-1));
          });
          expect(route.node_ids).toHaveLength(lines.length ? lines.length + 1 : 0);
          if (route.distance_m === null) return;
          const walked = sum(route.edge_ids.map((id) => lengths.get(id)!));
          expect(Math.abs(walked - route.distance_m)).toBeLessThan(ROUNDING_M);
        });
      });
    },
  );

  it("list each budget that buys another repair, within reach of the slider", () => {
    const note = savedPlan(SEATTLE, 0).saved!;

    expect(note.steps.map(({ repairs }) => repairs)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(note.steps.at(-1)!.cost).toBeLessThanOrEqual(note.largest_budget);
    expect(savedPlan(FREMONT, 0).saved!.steps).toEqual([{ cost: PAIR_COST, repairs: 2 }]);
  });

  it("open on the trip the repairs shorten most, or one they open", () => {
    const outcomes = (saved: SavedPlans) => {
      const note = savedPlan(saved, 0).saved!;
      const { current, after_repairs } = savedStreetRoute(saved, {
        start: note.trip.origin,
        end: note.trip.destination,
        profile: "wheelchair",
        budget: note.largest_budget,
      });
      return { current, after_repairs };
    };

    const shortened = outcomes(SEATTLE);
    const opened = outcomes(FREMONT);

    expect(shortened.after_repairs.distance_m).toBeLessThan(shortened.current.distance_m! / 1.5);
    expect(opened.current.status).toBe("uncertain");
    expect(opened.after_repairs.status).toBe("accessible");
  });

  it("mark the barriers a repair removed from a wheelchair route", () => {
    const { start, end, profile } = FREMONT.trips[0]!;

    const route = savedStreetRoute(FREMONT, { start, end: `d${end}`, profile, budget: PAIR_COST });

    expect(route.current.status).toBe("uncertain");
    expect(route.current.barriers_on_route.map(({ blocks_profile }) => blocks_profile)).toEqual([
      true,
      true,
    ]);
    expect(route.after_repairs.status).toBe("accessible");
    expect(route.after_repairs.barriers_avoided).toHaveLength(2);
  });

  it("explain a trip that was not saved", () => {
    const query = { start: "nowhere", end: "d0", profile: "wheelchair", budget: 0 };

    expect(() => savedStreetRoute(FREMONT, query)).toThrow(
      /this trip was not worked out in advance/i,
    );
  });
});

describe("when the service is down", () => {
  const respond = vi.fn();
  beforeEach(() => vi.stubGlobal("fetch", respond));
  afterEach(() => {
    vi.unstubAllGlobals();
    respond.mockReset();
  });
  const down = (url: string) =>
    Promise.resolve(
      url === "/plans/fremont.json" ? Response.json(fremont) : new Response("{}", { status: 503 }),
    );

  it("plans a city from its saved file and says when it was worked out", async () => {
    respond.mockImplementation(down);

    const plan = await fetchPlan("city:fremont", PAIR_COST, signal());

    expect(recommended(plan).selected_repair_ids).toHaveLength(2);
    expect(plan.saved?.computed_at).toBe(FREMONT.computed_at);
  });

  it("keeps the service's own message when nothing is saved for the choice", async () => {
    respond.mockImplementation(down);

    await expect(fetchPlan("city:fremont", 1, signal(), false)).rejects.toThrow(
      "The city plans are unavailable or still being prepared.",
    );
    await expect(fetchPlan("corridor", 1, signal())).rejects.toThrow(/could not complete this run/);
    await expect(fetchPlan("city:dc", 1, signal())).rejects.toThrow(/still being prepared/);
  });

  it("offers only the saved trips, and answers each of them", async () => {
    respond.mockImplementation(down);

    const ends = tripEnds(await fetchPlan("fremont_pilot", 0, signal()));
    const [origin] = ends.origins;
    const [destination] = ends.destinations;
    const query = {
      dataset: "fremont_pilot",
      origin: origin!.id,
      destination: destination!.id,
      profile: "wheelchair",
      budget: PAIR_COST,
    } as const;
    const route = await fetchRouteAnalysis(query, signal());

    expect(ends.origins).toHaveLength(5);
    expect(route).toEqual(savedRouteAnalysis(FREMONT, query));
    expect(route.saved_at).toBe(FREMONT.computed_at);
    expect(formatNumber(route.recommended_cost)).toBe("8,872");
  });
});
