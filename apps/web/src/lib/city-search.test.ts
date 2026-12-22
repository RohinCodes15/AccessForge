import { describe, expect, it } from "vitest";
import { suggestCities, type CityOption } from "./city-search";

const city = (slug: string, name: string, places: readonly string[]): CityOption => ({
  slug,
  name,
  region: "",
  detail: "",
  places,
  center: { lng: 0, lat: 0 },
  points: [],
});
const CITIES = [
  city("dc", "Washington, DC", ["Union Station", "Capitol Library"]),
  city("seattle", "Seattle, WA", ["King Street Station", "Central Library"]),
];

describe("suggestCities", () => {
  it("offers nothing until something is typed", () => {
    expect(suggestCities(CITIES, "  ")).toEqual([]);
  });

  it("matches the start of any word in a name", () => {
    expect(suggestCities(CITIES, "seat").map(({ label }) => label)).toEqual(["Seattle, WA"]);
    expect(suggestCities(CITIES, "eattle")).toEqual([]);
  });

  it("names the city of each matching place", () => {
    expect(suggestCities(CITIES, "library")).toEqual([
      { id: "dc-capitol-library", slug: "dc", label: "Capitol Library", city: "Washington, DC" },
      {
        id: "seattle-central-library",
        slug: "seattle",
        label: "Central Library",
        city: "Seattle, WA",
      },
    ]);
  });

  it("keeps the list short, with cities ahead of places", () => {
    const crowded = city("springfield", "Springfield", [
      ...Array.from({ length: 9 }, (_, index) => `Spring Park ${index}`),
    ]);

    const offered = suggestCities([crowded], "spring");

    expect(offered).toHaveLength(6);
    expect(offered[0]!.id).toBe("springfield");
  });
});
