import { describe, expect, test } from "vitest";
import { CITY_BARRIERS } from "@/test/city-barriers";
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
    "places every mapped barrier of %s on its street picture",
    (_name, { slug, barrierCount, plan }) => {
      expect(barrierCount).toBe(CITY_BARRIERS[slug]?.length);
      if (!barrierCount) return;
      expect(plan?.dots).toHaveLength(barrierCount ?? -1);
      expect(Math.max(...plan!.dots.flat().map(Math.abs))).toBeLessThanOrEqual(plan!.radius);
    },
  );
});
