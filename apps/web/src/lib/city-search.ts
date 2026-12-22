import type { LngLat } from "./barriers";

/** The card's picture: barriers over the city's streets (public/city-models/<slug>.svg). */
export type CityPlan = {
  /** Half the width of the street picture, in metres. */
  readonly radius: number;
  /** How far the picture is enlarged, so the barriers fill the card. */
  readonly zoom: number;
  /** Each barrier in metres east and south of the picture's middle. */
  readonly dots: readonly (readonly [number, number])[];
};
export type CityOption = {
  readonly slug: string;
  readonly name: string;
  readonly region: string;
  /** One short fact shown under the name; it follows `barrierCount` when there is one. */
  readonly detail: string;
  readonly barrierCount?: number;
  /** Has a card on the first screen of the home page. */
  readonly isFeatured?: boolean;
  readonly places: readonly string[];
  /** Where the card's small map looks, and the barriers it marks. */
  readonly center: LngLat;
  readonly points: readonly (readonly [number, number])[];
  readonly plan?: CityPlan;
};
export type CityMatches = {
  readonly cities: readonly CityOption[];
  /** The place that matched, when the words name a place rather than a city. */
  readonly place?: string;
};
export type Suggestion = {
  readonly id: string;
  readonly slug: string;
  readonly label: string;
  /** The city a place is in; cities themselves need no second line. */
  readonly city?: string;
};

const MAX_SUGGESTIONS = 6;

/** Lower-case words; "D.C." and "Fremont's" lose their punctuation. */
const words = (text: string) =>
  text
    .toLowerCase()
    .replace(/[.'’]/g, "")
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);

function matches(query: readonly string[], text: string): boolean {
  const targets = words(text);
  return query.every((word) => targets.some((target) => target.startsWith(word)));
}

const isNamed = (query: readonly string[], city: CityOption) =>
  matches(query, `${city.name} ${city.region}`);

/** Cities whose name starts the typed words; failing that, cities with a matching place. */
export function searchCities(cities: readonly CityOption[], text: string): CityMatches {
  const query = words(text);
  if (!query.length) return { cities };
  const named = cities.filter((city) => isNamed(query, city));
  if (named.length) return { cities: named };
  const withPlace = cities.filter((city) => city.places.some((place) => matches(query, place)));
  return {
    cities: withPlace,
    place: withPlace[0]?.places.find((place) => matches(query, place)),
  };
}

/** What to offer under the search box: matching cities by name first, then places in them. */
export function suggestCities(cities: readonly CityOption[], text: string): readonly Suggestion[] {
  const query = words(text);
  if (!query.length) return [];
  const named = cities
    .filter((city) => isNamed(query, city))
    .map(({ slug, name }) => ({ id: slug, slug, label: name }));
  const places = cities.flatMap(({ slug, name, places: all }) =>
    all
      .filter((place) => matches(query, place))
      .map((place) => ({
        id: `${slug}-${words(place).join("-")}`,
        slug,
        label: place,
        city: name,
      })),
  );
  return [...named, ...places].slice(0, MAX_SUGGESTIONS);
}
