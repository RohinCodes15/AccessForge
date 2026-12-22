import type { Barrier, BarrierType } from "./barriers";
import labels from "./city-barriers.json";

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
};

const TYPES: Readonly<Record<string, BarrierType>> = {
  NoCurbRamp: "missing_curb_ramp",
  CurbRamp: "missing_curb_ramp",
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

/** Barriers with data per city slug. Fremont has none: its reports come from the live service. */
export const CITY_BARRIERS: Readonly<Record<string, readonly Barrier[]>> = {
  dc: labels.dc.map((label) => toBarrier("dc", label)),
  seattle: labels.seattle.map((label) => toBarrier("seattle", label)),
};
