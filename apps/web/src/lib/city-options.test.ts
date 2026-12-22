import { describe, expect, test } from "vitest";
import { CITY_BARRIERS } from "@/test/city-barriers";
import { modelPoint } from "./city-model";
import { CITY_MODELS } from "./city-models";
import { CITY_OPTIONS } from "./city-options";

describe("CITY_OPTIONS", () => {
  test("has a card on the first screen for the cities with a repair plan only", () => {
    expect(CITY_OPTIONS.filter((city) => city.isFeatured).map(({ slug }) => slug)).toEqual([
      "dc",
      "seattle",
      "fremont",
    ]);
  });

  test.each(
    CITY_OPTIONS.filter((city) => city.isFeatured).map((city) => [city.name, city] as const),
  )(
    "places every barrier of %s that its street picture reaches",
    (_name, { slug, barrierCount, plan }) => {
      const rows = CITY_BARRIERS[slug]!;
      const { center } = CITY_MODELS[slug as keyof typeof CITY_MODELS];
      const inPicture = rows.filter(
        (row) => Math.hypot(...modelPoint(center, row.location)) < plan!.radius,
      );

      expect(barrierCount).toBe(rows.length);
      expect(inPicture.length).toBeGreaterThan(0);
      expect(plan!.dots).toHaveLength(inPicture.length);
    },
  );
});
