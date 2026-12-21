import type { LngLat } from "./barriers";
import demoPlaces from "./demo-places.json";

export type DemoPlace = (typeof demoPlaces.cities)["fremont"]["places"][number];
export type City = {
  readonly slug: string;
  readonly name: string;
  readonly places: readonly DemoPlace[];
  /** Middle of the city's demo places, where its map lands. */
  readonly center: LngLat;
};

const mean = (values: readonly number[]) =>
  values.reduce((sum, value) => sum + value, 0) / values.length;

function city(slug: string, { city: name, places }: { city: string; places: DemoPlace[] }): City {
  return {
    slug,
    name,
    places,
    center: {
      lng: mean(places.map((place) => place.longitude)),
      lat: mean(places.map((place) => place.latitude)),
    },
  };
}

export const CITIES: readonly City[] = [
  city("dc", demoPlaces.cities.washington_dc),
  city("seattle", demoPlaces.cities.seattle),
  city("fremont", demoPlaces.cities.fremont),
];

export function findCity(slug: string): City | undefined {
  return CITIES.find((item) => item.slug === slug);
}
