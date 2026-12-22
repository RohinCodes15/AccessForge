import { describe, expect, it } from "vitest";
import corridorPlan from "@/test/corridor-plan.json";
import type { Network, Plan } from "./planning-api";
import {
  groupName,
  homeLabel,
  homeName,
  nearestStop,
  placeLabel,
  placeShortName,
  suggestedTrip,
  tripEnds,
} from "./trips";

const plan = corridorPlan as unknown as Plan;
const BLOCK = { id: "060014418003001", node_id: "a", weight: 1, group: "all" };
const CITY: Network = {
  ...plan.network,
  nodes: [{ id: "a", x_m: 0, y_m: 0, lng: -121.97, lat: 37.55 }],
  origins: [{ ...BLOCK, id: "060014418003000" }, BLOCK],
  destinations: [
    { id: "p", node_id: "a", category: "grocery", weight: 1, name: "Safeway" },
    { id: "q", node_id: "a", category: "transit", weight: 1, name: null },
  ],
};

describe("names of homes and places", () => {
  it("numbers census blocks as groups of homes and gives the block's own number", () => {
    expect(homeName(CITY, BLOCK.id)).toBe("Homes 2");
    expect(homeLabel(CITY, BLOCK)).toBe("Homes 2, census block 3001");
  });

  it("numbers the homes and destinations of a made-up network", () => {
    const [home] = plan.network.origins;
    const [clinic] = plan.network.destinations;

    expect(homeLabel(plan.network, home!)).toBe("Home 1 (Corridor)");
    expect(placeLabel(plan.network, clinic!)).toBe("Destination 1 (Healthcare)");
  });

  it("calls a mapped place by its name, or by its kind when the map has none", () => {
    expect(CITY.destinations.map((place) => placeLabel(CITY, place))).toEqual([
      "Safeway (Grocery store)",
      "Transit stop",
    ]);
    expect(placeShortName(CITY, "p")).toBe("Safeway");
  });

  it("counts grid rows from one and spells out everyone", () => {
    expect(["row0", "all", "corridor"].map(groupName)).toEqual(["Row 1", "All homes", "Corridor"]);
  });
});

describe("trips a page can offer", () => {
  it("offers every home and place of a live plan and only the saved ones of a saved plan", () => {
    const saved = {
      computed_at: "2026-12-20T00:00:00Z",
      largest_budget: 10_000,
      steps: [],
      origin_ids: [BLOCK.id],
      destination_ids: ["q"],
      trip: { origin: BLOCK.id, destination: "q" },
    };

    expect(tripEnds({ network: CITY }).origins).toHaveLength(2);
    const ends = tripEnds({ network: CITY, saved });
    expect(ends.origins.map(({ id }) => id)).toEqual([BLOCK.id]);
    expect(ends.destinations.map(({ id }) => id)).toEqual(["q"]);
    expect(suggestedTrip({ ...plan, saved })).toEqual(saved.trip);
  });

  it("picks the listed stop closest to a point, measured on the ground", () => {
    const stops = [
      { id: "east", lng: -121.96, lat: 37.55 },
      { id: "north", lng: -121.97, lat: 37.5585 },
    ];

    // The north one is closer in degrees; at this latitude the east one is closer in meters.
    expect(nearestStop(stops, { lng: -121.97, lat: 37.55 })?.id).toBe("east");
    expect(nearestStop(stops, { lng: -121.97, lat: 37.552 })?.id).toBe("north");
    expect(nearestStop([], { lng: 0, lat: 0 })).toBeUndefined();
  });
});
