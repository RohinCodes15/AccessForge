import { CITIES, type City } from "./cities";
import { modelPoint, type CityModel } from "./city-model";
import { CITY_MODELS } from "./city-models";
import cityPoints from "./city-points.json";
import type { CityOption, CityPlan } from "./city-search";

const REGIONS: Readonly<Record<string, string>> = {
  dc: "District of Columbia",
  seattle: "Washington State",
  fremont: "California Bay Area",
};
const POINTS = cityPoints as unknown as Readonly<Record<string, CityOption["points"]>>;
const MODELS: Readonly<Record<string, CityModel>> = CITY_MODELS;
/** The card's picture frames the barriers with this much street around them. */
const FRAME_MARGIN = 2.2;
const WIDEST_FRAME = 1.15;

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

function cityOption({ slug, name, places, center, barrierCount, hasPlan }: City): CityOption {
  const points = POINTS[slug] ?? [];
  return {
    slug,
    name,
    region: REGIONS[slug] ?? "",
    detail: "barriers on the map",
    barrierCount,
    isFeatured: hasPlan,
    places: places.map((place) => place.name),
    center,
    points,
    plan: hasPlan ? cityPlan(slug, points) : undefined,
  };
}

/** Only what the search and the cards need, so the barrier records stay out of the download. */
export const CITY_OPTIONS: readonly CityOption[] = CITIES.map(cityOption);
