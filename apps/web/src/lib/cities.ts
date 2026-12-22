import type { LngLat } from "./barriers";
import cityIndex from "./city-index.json";
import demoPlaces from "./demo-places.json";
import networkPlaces from "./network-places.json";

export type DemoPlace = (typeof demoPlaces.cities)["fremont"]["places"][number];
/** Project Sidewalk's numbers for the whole city, from data/cities/stats.json. */
export type Citywide = {
  /** Every label, including the ones that mark a good curb ramp or a crosswalk. */
  readonly labels: number;
  /** The labels that mark a barrier. */
  readonly barriers: number;
  /** Whole percent of the city's streets. */
  readonly mappedPercent: number;
  readonly retrieved: string;
};
export type City = {
  readonly slug: string;
  readonly name: string;
  readonly source: "project_sidewalk" | "open_map_data";
  /** Where the city's map lands: the middle of its barriers. */
  readonly center: LngLat;
  /** How many barriers the city's own map shows; they cover only part of the city. */
  readonly barrierCount: number;
  /** Its plans are also saved in public/plans, for when the planning service does not answer. */
  readonly hasPlan: boolean;
  /** Missing where Project Sidewalk does not work. */
  readonly citywide?: Citywide;
  readonly places: readonly DemoPlace[];
};

const PLACES: readonly { city: string; places: readonly DemoPlace[] }[] = [
  ...Object.values(demoPlaces.cities),
  ...networkPlaces,
];

/** Every city with barriers. scripts/build-city-data.mjs finds them in data/barriers/. */
export const CITIES: readonly City[] = (cityIndex as readonly Omit<City, "places">[]).map(
  (city) => ({ ...city, places: PLACES.find((item) => item.city === city.name)?.places ?? [] }),
);

export function findCity(slug: string): City | undefined {
  return CITIES.find((item) => item.slug === slug);
}
