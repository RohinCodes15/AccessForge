import dc from "../../public/city-models/dc.json";
import fremont from "../../public/city-models/fremont.json";
import seattle from "../../public/city-models/seattle.json";
import type { CityModel } from "./city-model";

/**
 * The demo cities' models, for server components only: each is 60 to 130 KB. In the browser, fetch
 * cityModelUrl(slug) instead.
 */
export const CITY_MODELS = { dc, fremont, seattle } satisfies Record<string, CityModel>;
export type ModeledCity = keyof typeof CITY_MODELS;
