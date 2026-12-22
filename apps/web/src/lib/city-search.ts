export type CityOption = {
  readonly slug: string;
  readonly name: string;
  readonly region: string;
  /** One short fact shown under the name. */
  readonly detail: string;
  readonly places: readonly string[];
};
export type CityMatches = {
  readonly cities: readonly CityOption[];
  /** The place that matched, when the words name a place rather than a city. */
  readonly place?: string;
};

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

/** Cities whose name starts the typed words; failing that, cities with a matching place. */
export function searchCities(cities: readonly CityOption[], text: string): CityMatches {
  const query = words(text);
  if (!query.length) return { cities };
  const named = cities.filter((city) => matches(query, `${city.name} ${city.region}`));
  if (named.length) return { cities: named };
  const withPlace = cities.filter((city) => city.places.some((place) => matches(query, place)));
  return {
    cities: withPlace,
    place: withPlace[0]?.places.find((place) => matches(query, place)),
  };
}
