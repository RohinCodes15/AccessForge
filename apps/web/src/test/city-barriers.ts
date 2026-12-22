import type { Barrier } from "@/lib/barriers";
import { CITIES } from "@/lib/cities";
import { toBarriers } from "@/lib/city-barriers";
import { loadCityRows } from "@/lib/city-rows";

/** Every city's barriers by slug. Tests may load them all at once; a page never does. */
export const CITY_BARRIERS: Readonly<Record<string, readonly Barrier[]>> = Object.fromEntries(
  await Promise.all(
    CITIES.map(async (city) => [city.slug, toBarriers(city, await loadCityRows(city.slug))]),
  ),
);
