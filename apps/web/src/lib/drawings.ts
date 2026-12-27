import type { DestinationTypeId } from "@/components/barriers/place-types";
import type { BarrierSource, BarrierType, VerificationState } from "./barriers";

/**
 * AccessForge's own symbols. Kinds of barrier, place and source are small 3D pictures
 * (scripts/pictures/symbols.ts); statuses and pages are 24×24 two-tone sketches in the text colour.
 * They are always decorative: a text label next to them says the same thing. Shared by React
 * (components/ui/Icon) and by map markers, which are built outside React.
 */
export type Sketch = { readonly fill: string; readonly lines: readonly string[] };
export type Picture = { readonly picture: string };
export type Drawing = Sketch | Picture;

/** The width and height of every symbol's picture. */
export const PICTURE_SIZE = 192;
const symbol = (name: string): Picture => ({ picture: `/pictures/symbol-${name}.webp` });

export const BARRIER_DRAWINGS: Record<BarrierType, Picture> = {
  // Someone in a wheelchair, stopped by a step.
  missing_curb_ramp: symbol("barrier-missing_curb_ramp"),
  // A slab broken in two.
  surface_problem: symbol("barrier-surface_problem"),
  // A traffic cone.
  obstruction: symbol("barrier-obstruction"),
  // Paving that stops, crossed out where it should go on.
  no_sidewalk: symbol("barrier-no_sidewalk"),
  // Someone in a wheelchair on a hill.
  steep_slope: symbol("barrier-steep_slope"),
};

export const SOURCE_DRAWINGS: Record<BarrierSource, Picture> = {
  // A few people.
  community_report: symbol("source-community"),
  // City hall.
  city_record: symbol("source-city"),
  // A checked clipboard.
  field_verification: symbol("source-field"),
  // A map with a pin.
  open_map_data: symbol("source-osm"),
  // Labels are drawn on street photos: a camera.
  project_sidewalk: symbol("source-sidewalk"),
};

// Parks are destinations in the planner but not a place type of their own on the city maps.
export const PLACE_DRAWINGS: Record<DestinationTypeId | "park", Picture> = {
  health: symbol("place-health"),
  education: symbol("place-education"),
  community: symbol("place-community"),
  food: symbol("place-food"),
  transit: symbol("place-transit"),
  park: symbol("place-park"),
};

/** How far a report has come. Bold enough to be read in the corner of a map marker. */
export const STATUS_DRAWINGS: Record<VerificationState | "unknown", Sketch> = {
  // Nobody knows yet.
  unverified: {
    fill: "",
    lines: ["M8 8.6a4.1 4.1 0 1 1 5.9 3.6c-1.3.7-1.9 1.4-1.9 2.8", "M12 19.4v.01"],
  },
  // It is really there.
  confirmed: { fill: "", lines: ["M12 4.6v9", "M12 19.2v.01"] },
  rejected: { fill: "", lines: ["M6.5 6.5l11 11", "M17.5 6.5l-11 11"] },
  // A clock: its time will come.
  repair_planned: { fill: "", lines: ["M12 5v7.4l4.8 3"] },
  // A wrench.
  repair_completed: {
    fill: "",
    lines: ["M5.6 18.4l7.2-7.2", "M19.2 8.6a4.6 4.6 0 1 1-3.8-3.8l-2 2.6 1.2 2 2 1.200z"],
  },
  resolved: { fill: "", lines: ["M5.4 12.8l4.4 4.4 8.8-9.8"] },
  unknown: { fill: "", lines: ["M6.5 12h11"] },
};

/** One drawing per page, keyed by its address (lib/navigation.ts). */
export const PAGE_DRAWINGS: Record<string, Sketch> = {
  "/": {
    fill: "M6 10l6-5.5 6 5.5v10H6z",
    lines: ["M3 11.5L12 4l9 7.5", "M6 9.5v10.5h12V9.5", "M10 20v-5.5h4V20"],
  },
  "/city/fremont": {
    fill: "M11 9.5h8.5V20.5H11z",
    lines: [
      "M2.5 20.5h19",
      "M4.5 20.5V7L11 3.5v17",
      "M11 9.5h8.5v11",
      "M7.7 9v.01M7.7 12.5v.01M7.7 16v.01M15.2 13v.01M15.2 16.5v.01",
    ],
  },
  "/barriers": {
    fill: "M12 21.5S5 15.3 5 10a7 7 0 0 1 14 0c0 5.3-7 11.5-7 11.5z",
    lines: [
      "M12 21.5S5 15.3 5 10a7 7 0 0 1 14 0c0 5.3-7 11.5-7 11.5z",
      "M12 6.8v4",
      "M12 13.6v.01",
    ],
  },
  "/report": {
    fill: "M12 17a4 4 0 1 0 0-8 4 4 0 0 0 0 8z",
    lines: ["M3 7.5h4.5L9 5h6l1.5 2.5H21V20H3z", "M12 10.5v5M9.5 13h5"],
  },
  "/trips": {
    fill: "M6 21a3 3 0 1 0 0-6 3 3 0 0 0 0 6z",
    lines: [
      "M6 21a3 3 0 1 0 0-6 3 3 0 0 0 0 6z",
      "M18 9a3 3 0 1 0 0-6 3 3 0 0 0 0 6z",
      "M9 18h5a3.5 3.5 0 0 0 3.5-3.5V9",
    ],
  },
  "/verify": {
    fill: "M12 3l8 3v5.5c0 4.8-3.3 8.5-8 10-4.7-1.5-8-5.2-8-10V6z",
    lines: ["M12 3l8 3v5.5c0 4.8-3.3 8.5-8 10-4.7-1.5-8-5.2-8-10V6z", "M8.5 12l2.5 2.5 4.5-5"],
  },
  "/planner": {
    fill: "M4 14h16v6H4z",
    lines: ["M4 5h16", "M4 12h16", "M4 19h16", "M9 7.2V2.8M15.5 14.2V9.8M7 21.2v-4.4"],
  },
  "/routes": {
    fill: "M4 20l3.5-13h9L20 20z",
    lines: ["M4 20l4-16", "M20 20L16 4", "M12 5v2.5M12 11v2.5M12 17v2.5"],
  },
  "/pilot": {
    fill: "M10 9h4v11.5h-4z",
    lines: ["M3 20.5h18", "M4.5 20.5V14h4v6.5", "M10 20.5V9h4v11.5", "M15.5 20.5V4h4v16.5"],
  },
  "/accessibility": {
    fill: "M10.5 21a5.5 5.5 0 1 0 0-11 5.5 5.5 0 0 0 0 11z",
    lines: [
      "M10 5.2a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3z",
      "M10 7.5v6h5.5l2.5 5.5h2.5",
      "M10 10.2h4.5",
      "M8 11.5a5.2 5.2 0 1 0 7 7",
    ],
  },
  "/whats-new": {
    fill: "M12 3l2.3 6.7L21 12l-6.7 2.3L12 21l-2.3-6.7L3 12l6.7-2.3z",
    lines: ["M12 3l2.3 6.7L21 12l-6.7 2.3L12 21l-2.3-6.7L3 12l6.7-2.3z"],
  },
  "/credits": {
    fill: "M12 9c4.7 0 8.5-1.3 8.5-3S16.7 3 12 3 3.5 4.3 3.5 6 7.3 9 12 9z",
    lines: [
      "M12 9c4.7 0 8.5-1.3 8.5-3S16.7 3 12 3 3.5 4.3 3.5 6 7.3 9 12 9z",
      "M3.5 6v12c0 1.7 3.8 3 8.5 3s8.5-1.3 8.5-3V6",
      "M3.5 12c0 1.7 3.8 3 8.5 3s8.5-1.3 8.5-3",
    ],
  },
};

const SVG_NAMESPACE = "http://www.w3.org/2000/svg";

/** The same drawing as a DOM element, for map markers. */
export function drawingElement(
  drawing: Drawing,
  className: string,
): SVGSVGElement | HTMLImageElement {
  if ("picture" in drawing) {
    const image = document.createElement("img");
    image.alt = "";
    image.width = PICTURE_SIZE;
    image.height = PICTURE_SIZE;
    // Dragging it would drag the picture, not the map.
    image.draggable = false;
    image.className = `af-symbol ${className}`;
    image.src = drawing.picture;
    return image;
  }
  const svg = document.createElementNS(SVG_NAMESPACE, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("class", `af-icon ${className}`);
  const fill = document.createElementNS(SVG_NAMESPACE, "path");
  fill.setAttribute("d", drawing.fill);
  fill.setAttribute("data-fill", "");
  svg.append(
    fill,
    ...drawing.lines.map((d) => {
      const path = document.createElementNS(SVG_NAMESPACE, "path");
      path.setAttribute("d", d);
      return path;
    }),
  );
  return svg;
}
