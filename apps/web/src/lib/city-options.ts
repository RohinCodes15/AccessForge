import { CITIES, type City } from "./cities";
import { CITY_BARRIERS } from "./city-barriers";
import { modelPoint, type CityModel } from "./city-model";
import { CITY_MODELS } from "./city-models";
import type { CityOption, CityPlan } from "./city-search";

const REGIONS: Readonly<Record<string, string>> = {
  dc: "District of Columbia",
  seattle: "Washington State",
  fremont: "California Bay Area",
};
const COORDINATE_DIGITS = 5;
const MODELS: Readonly<Record<string, CityModel>> = CITY_MODELS;
/** The card's picture frames the barriers with this much street around them. */
const FRAME_MARGIN = 2.2;
const WIDEST_FRAME = 1.15;

const point = (lng: number, lat: number) =>
  [Number(lng.toFixed(COORDINATE_DIGITS)), Number(lat.toFixed(COORDINATE_DIGITS))] as const;

function cityPlan(slug: string, points: CityOption["points"]): CityPlan | undefined {
  const model = MODELS[slug];
  if (!model) return undefined;
  const dots = points.map(([lng, lat]) => {
    const [x, y] = modelPoint(model.center, { lng, lat });
    return [Math.round(x), Math.round(y)] as const;
  });
  const reach = Math.max(1, ...dots.flat().map(Math.abs));
  return {
    radius: model.radius,
    zoom: Math.max(WIDEST_FRAME, model.radius / (reach * FRAME_MARGIN)),
    dots,
  };
}

function cityOption({ slug, name, places, center }: City): CityOption {
  const barriers = CITY_BARRIERS[slug];
  const points = barriers
    ? barriers.map(({ location }) => point(location.lng, location.lat))
    : places.map(({ longitude, latitude }) => point(longitude, latitude));
  return {
    slug,
    name,
    region: REGIONS[slug] ?? "",
    detail: barriers ? "sidewalk barriers mapped" : "Our pilot city",
    barrierCount: barriers?.length,
    places: places.map((place) => place.name),
    center,
    points,
    plan: cityPlan(slug, points),
  };
}

/** Only what the search and the cards need, so the barrier records stay out of the download. */
export const CITY_OPTIONS: readonly CityOption[] = CITIES.map(cityOption);
