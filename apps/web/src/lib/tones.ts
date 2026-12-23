import type { DestinationTypeId } from "@/components/barriers/place-types";
import type { BarrierSource, Severity } from "./barriers";

// Colour classes for the semantic palette (src/styles/tokens.css). Written out in full so Tailwind
// finds them. A colour never stands alone: an icon, a name or a number always says the same.

export const SOURCE_TONES: Record<BarrierSource, string> = {
  community_report: "text-source-community",
  city_record: "text-source-city",
  field_verification: "text-source-field",
  open_map_data: "text-source-osm",
  project_sidewalk: "text-source-sidewalk",
};

export const PLACE_TONES: Record<DestinationTypeId, string> = {
  health: "text-place-health",
  education: "text-place-education",
  community: "text-place-community",
  food: "text-place-food",
  transit: "text-place-transit",
};

export const SEVERITY_FILLS: Record<Severity, string> = {
  1: "bg-severity-1",
  2: "bg-severity-2",
  3: "bg-severity-3",
  4: "bg-severity-4",
  5: "bg-severity-5",
};

/** In the order of EQUITY_LEVELS (lib/equity.ts). */
export const EQUITY_FILLS = [
  "bg-equity-1",
  "bg-equity-2",
  "bg-equity-3",
  "bg-equity-4",
  "bg-equity-5",
] as const;
