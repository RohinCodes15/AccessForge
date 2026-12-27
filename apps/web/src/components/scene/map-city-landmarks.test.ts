import { describe, expect, it } from "vitest";
import { findCity } from "@/lib/cities";
import { LANDMARK_SPOTS, landmarkParts } from "./map-city-landmarks";

describe("landmarks on the map", () => {
  it.each(LANDMARK_SPOTS)("stands $id's within reach of its own city", ({ id, lng, lat }) => {
    const city = findCity(id);

    expect(city).toBeDefined();
    expect(Math.abs(city!.center.lng - lng)).toBeLessThan(0.15);
    expect(Math.abs(city!.center.lat - lat)).toBeLessThan(0.15);
  });

  it.each(LANDMARK_SPOTS)("has a model for $id", async ({ id }) => {
    expect((await landmarkParts(id)).length).toBeGreaterThan(0);
  });
});
