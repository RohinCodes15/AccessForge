import type { CityRow } from "./city-barriers";

/** One city's barriers, for server components only: up to half a megabyte. */
export async function loadCityRows(slug: string): Promise<readonly CityRow[]> {
  const { default: rows } = await import(`./city-barriers/${slug}.json`);
  return rows;
}
