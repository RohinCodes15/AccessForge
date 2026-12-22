import type { LngLat } from "./barriers";
import { CITY_BARRIERS } from "./city-barriers";
import demoPlaces from "./demo-places.json";
import networkPlaces from "./network-places.json";

export type DemoPlace = (typeof demoPlaces.cities)["fremont"]["places"][number];
export type City = {
  readonly slug: string;
  readonly name: string;
  readonly places: readonly DemoPlace[];
  /** Where the city's map lands: the middle of its barriers. */
  readonly center: LngLat;
};

const mean = (values: readonly number[]) =>
  values.reduce((sum, value) => sum + value, 0) / values.length;

function city(slug: string, { city: name, places }: { city: string; places: DemoPlace[] }): City {
  const points =
    CITY_BARRIERS[slug]?.map(({ location }) => location) ??
    places.map(({ longitude, latitude }) => ({ lng: longitude, lat: latitude }));
  return {
    slug,
    name,
    places,
    center: {
      lng: mean(points.map(({ lng }) => lng)),
      lat: mean(points.map(({ lat }) => lat)),
    },
  };
}

export const CITIES: readonly City[] = [
  city("dc", demoPlaces.cities.washington_dc),
  city("seattle", demoPlaces.cities.seattle),
  city("fremont", demoPlaces.cities.fremont),
  ...networkPlaces.map((item) => city(item.slug, item)),
];

export function findCity(slug: string): City | undefined {
  return CITIES.find((item) => item.slug === slug);
}
