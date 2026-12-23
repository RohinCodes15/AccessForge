import { BARRIER_TYPES, type Barrier, type BarrierType } from "./barriers";
import type { City } from "./cities";

/** A volunteer's label, as scripts/build-city-data.mjs keeps it. */
type Label = {
  readonly id: number;
  readonly label: string;
  readonly lng: number;
  readonly lat: number;
  readonly severity: number | null;
  readonly isAgreed: boolean;
  readonly tags: readonly string[];
  readonly area: string;
  readonly photographed: string;
  readonly labeled: string;
  readonly equity?: number;
};

const TYPES: Readonly<Record<string, BarrierType>> = {
  NoCurbRamp: "missing_curb_ramp",
  Obstacle: "obstruction",
  SurfaceProblem: "surface_problem",
  NoSidewalk: "no_sidewalk",
};

function toBarrier(slug: string, label: Label): Barrier {
  const type = TYPES[label.label];
  if (!type) throw new Error(`Unknown Project Sidewalk label type: ${label.label}`);
  return {
    id: `project-sidewalk-${slug}-${label.id}`,
    name: `Project Sidewalk label ${label.id}`,
    type,
    // Their scale is not ours, so their rating is quoted in the description instead.
    severity: null,
    equityScore: label.equity,
    state: "unverified",
    source: "project_sidewalk",
    dataKind: "imported",
    location: { lng: label.lng, lat: label.lat },
    locationDescription: `${label.area}, ${label.lat.toFixed(5)}, ${label.lng.toFixed(5)}`,
    reportedOn: label.labeled.slice(0, 10),
    description: [
      `Labeled by a volunteer from a street photo taken ${label.photographed}.`,
      label.severity === null ? "" : `Project Sidewalk severity rating: ${label.severity}.`,
      label.tags.length ? `Tags: ${label.tags.join(", ")}.` : "",
      label.isAgreed ? "Other Project Sidewalk volunteers agreed with this label." : "",
    ]
      .filter(Boolean)
      .join(" "),
    evidence: [
      {
        source: "project_sidewalk",
        source_ref: `${slug} label ${label.id}`,
        source_version: null,
        observed_at: label.photographed,
        recorded_at: label.labeled,
      },
    ],
  };
}

type MappedFeature = {
  readonly ref: string;
  readonly type: string;
  readonly reasons: readonly string[];
  readonly lng: number;
  readonly lat: number;
  readonly street: string | null;
  readonly retrieved: string;
  readonly equity?: number;
};

function isBarrierType(type: string): type is BarrierType {
  return (BARRIER_TYPES as readonly string[]).includes(type);
}

/** A barrier read from OpenStreetMap tags. A mapper wrote the tag; nobody checked the street. */
function fromOpenStreetMap(city: string, feature: MappedFeature): Barrier {
  const { ref, type, reasons, lng, lat, street, retrieved } = feature;
  if (!isBarrierType(type)) throw new Error(`Unknown barrier type from OpenStreetMap: ${type}`);
  return {
    id: `osm-${ref.replace("/", "-")}`,
    name: `OpenStreetMap ${ref.replace("/", " ")}`,
    type,
    severity: null,
    equityScore: feature.equity,
    state: "unverified",
    source: "open_map_data",
    dataKind: "imported",
    location: { lng, lat },
    locationDescription: `${street ?? city}, ${lat.toFixed(5)}, ${lng.toFixed(5)}`,
    reportedOn: retrieved.slice(0, 10),
    description: `Inferred from OpenStreetMap: ${reasons.join(", ")}. Nobody has checked it on site.`,
    evidence: [
      {
        source: "open_map_data",
        source_ref: ref,
        source_version: null,
        observed_at: retrieved,
        recorded_at: retrieved,
      },
    ],
  };
}

/** One line of src/lib/city-barriers/<slug>.json. */
export type CityRow = Label | MappedFeature;

/** The rows are a third of the size of the barriers they stand for, so they travel instead. */
export function toBarriers(
  { slug, name }: Pick<City, "slug" | "name">,
  rows: readonly CityRow[],
): readonly Barrier[] {
  return rows.map((row) =>
    "label" in row ? toBarrier(slug, row) : fromOpenStreetMap(name.split(",")[0]!, row),
  );
}
