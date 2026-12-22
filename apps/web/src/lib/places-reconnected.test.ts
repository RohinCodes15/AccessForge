import { describe, expect, it } from "vitest";
import corridorPlan from "@/test/corridor-plan.json";
import { placesReconnected } from "./places-reconnected";
import type { Network, Plan } from "./planning-api";

// Home, then two barriers in a row, then a clinic: only fixing both opens the way.
const CORRIDOR = (corridorPlan as unknown as Plan).network;
const both = CORRIDOR.repairs.map(({ id }) => id);

describe("placesReconnected", () => {
  it("counts the clinic once both barriers on the way are fixed", () => {
    expect(placesReconnected(CORRIDOR, both)).toHaveLength(1);
  });

  it("counts nothing for half a way, or for no repairs", () => {
    expect(placesReconnected(CORRIDOR, both.slice(0, 1))).toEqual([]);
    expect(placesReconnected(CORRIDOR, [])).toEqual([]);
  });

  it("does not count a place that stays too far to reach", () => {
    const near: Network = {
      ...CORRIDOR,
      profiles: CORRIDOR.profiles.map((profile) => ({ ...profile, threshold_m: 1 })),
    };

    expect(placesReconnected(near, both)).toEqual([]);
  });

  it("does not count a place that was within reach all along", () => {
    const open: Network = {
      ...CORRIDOR,
      profiles: CORRIDOR.profiles.map((profile) => ({ ...profile, impassable_types: [] })),
    };

    expect(placesReconnected(open, both)).toEqual([]);
  });

  it("counts nothing when the service has no wheelchair profile", () => {
    expect(placesReconnected({ ...CORRIDOR, profiles: [] }, both)).toEqual([]);
  });
});
