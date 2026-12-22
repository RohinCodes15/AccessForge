import { PLACE_DRAWINGS, type Drawing } from "./drawings";

export type PlaceCategory = {
  /** One place of this kind, for a name the data leaves out. */
  readonly label: string;
  readonly drawing: Drawing;
};

// The planning engine's own names for kinds of destination (pipelines/ingest).
const HEALTHCARE: PlaceCategory = { label: "Healthcare", drawing: PLACE_DRAWINGS.health };
const CATEGORIES: Readonly<Record<string, PlaceCategory>> = {
  healthcare: HEALTHCARE,
  // The demonstration networks' word for the same kind.
  health: HEALTHCARE,
  transit: { label: "Transit stop", drawing: PLACE_DRAWINGS.transit },
  civic: { label: "Civic building", drawing: PLACE_DRAWINGS.community },
  grocery: { label: "Grocery store", drawing: PLACE_DRAWINGS.food },
  education: { label: "School", drawing: PLACE_DRAWINGS.education },
  park: { label: "Park", drawing: PLACE_DRAWINGS.park },
};
const OTHER: PlaceCategory = { label: "Place", drawing: PLACE_DRAWINGS.community };

export const placeCategory = (category: string): PlaceCategory => CATEGORIES[category] ?? OTHER;

/** What to call a listed place; one without a name in OpenStreetMap goes by its kind. */
export const placeName = (place: { readonly name?: string | null; readonly category: string }) =>
  place.name ?? placeCategory(place.category).label;
