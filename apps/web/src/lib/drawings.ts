import type { DestinationTypeId } from "@/components/barriers/place-types";
import type { BarrierSource, BarrierType } from "./barriers";

/**
 * AccessForge's own icons: one 24×24 two-tone drawing per barrier type, data source, kind of place
 * and page. A soft area sits under round strokes, both in the text colour. They are always
 * decorative: a text label next to them says the same thing. Shared by React (components/ui/Icon)
 * and by map markers, which are built outside React.
 */
export type Drawing = { readonly fill: string; readonly lines: readonly string[] };

export const BARRIER_DRAWINGS: Record<BarrierType, Drawing> = {
  // A wheel stopped by the face of a raised curb.
  missing_curb_ramp: {
    fill: "M13.5 9.5H22V21h-8.5z",
    lines: [
      "M2 21h11.5V9.5H22",
      "M6.8 20.6a4.3 4.3 0 1 0 0-8.6 4.3 4.3 0 0 0 0 8.6z",
      "M6.8 16.3h.01",
    ],
  },
  // A paving slab cracked through, one half sunk.
  surface_problem: {
    fill: "M11.5 8.5H22v11H9.5l3-4.5-3.5-2z",
    lines: ["M10 5.5H2.5v11h4", "M12 5.5l-3 4 3.5 2-3.5 5", "M14.5 8.5H22v11H10.5"],
  },
  // A traffic cone standing in the way.
  obstruction: {
    fill: "M9.2 10h5.6l1.7 5.5h-9z",
    lines: ["M3 20.5h18", "M6 20.5L10.8 4h2.4L18 20.5", "M9.2 10h5.6", "M7.5 15.5h9"],
  },
  // A path that stops, crossed out where it should go on.
  no_sidewalk: {
    fill: "M6.5 12h11L21 21H3z",
    lines: ["M3 21l3.5-9h11l3.5 9", "M9.2 3.2l5.6 5.6", "M14.8 3.2L9.2 8.8"],
  },
  // A slope too steep to climb, with its angle marked.
  steep_slope: {
    fill: "M2.5 20h19V6z",
    lines: ["M2.5 20h19V6z", "M10 20a8 8 0 0 0-1.5-4.5"],
  },
};

export const SOURCE_DRAWINGS: Record<BarrierSource, Drawing> = {
  // Someone speaking up.
  community_report: {
    fill: "M4 4.5h16v11.5h-8.5L7 20.5V16H4z",
    lines: ["M4 4.5h16v11.5h-8.5L7 20.5V16H4z", "M8 8.8h8", "M8 12h5"],
  },
  // City hall.
  city_record: {
    fill: "M3.5 10.5L12 4l8.5 6.5z",
    lines: ["M3.5 10.5L12 4l8.5 6.5z", "M3 20.5h18", "M6 11v9M10 11v9M14 11v9M18 11v9"],
  },
  // Checked on site.
  field_verification: {
    fill: "M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13z",
    lines: [
      "M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13z",
      "M15.4 15.4L21 21",
      "M7.7 10.6l2 2 3.6-3.8",
    ],
  },
  // A folded map.
  open_map_data: {
    fill: "M9 4l6 2.5V20l-6-2.5z",
    lines: ["M3 6.5L9 4l6 2.5L21 4v13.5L15 20l-6-2.5L3 20z", "M9 4v13.5", "M15 6.5V20"],
  },
  // Labels drawn on street photos.
  project_sidewalk: {
    fill: "M12 17a4 4 0 1 0 0-8 4 4 0 0 0 0 8z",
    lines: [
      "M3 7.5h4.5L9 5h6l1.5 2.5H21V20H3z",
      "M12 17a4 4 0 1 0 0-8 4 4 0 0 0 0 8z",
      "M18 10.5h.01",
    ],
  },
};

// Parks are destinations in the planner but not a place type of their own on the city maps.
export const PLACE_DRAWINGS: Record<DestinationTypeId | "park", Drawing> = {
  health: {
    fill: "M9.3 3.5h5.4v5.8h5.8v5.4h-5.8v5.8H9.3v-5.8H3.5V9.3h5.8z",
    lines: ["M9.3 3.5h5.4v5.8h5.8v5.4h-5.8v5.8H9.3v-5.8H3.5V9.3h5.8z"],
  },
  education: {
    fill: "M12 4.5L22 9.5l-10 5-10-5z",
    lines: [
      "M12 4.5L22 9.5l-10 5-10-5z",
      "M6 11.8v4.7c0 1.5 2.7 2.8 6 2.8s6-1.3 6-2.8v-4.7",
      "M22 9.5v5.5",
    ],
  },
  community: {
    fill: "M12 6.5c2-1.5 5-2 9-2v13c-4 0-7 .5-9 2z",
    lines: [
      "M12 6.5c-2-1.5-5-2-9-2v13c4 0 7 .5 9 2 2-1.5 5-2 9-2v-13c-4 0-7 .5-9 2z",
      "M12 6.5v13",
    ],
  },
  food: {
    fill: "M3.5 10h17l-1.9 9.5H5.4z",
    lines: ["M3.5 10h17l-1.9 9.5H5.4z", "M8 10l3-6", "M16 10l-3-6", "M9.7 13.5v2.5M14.3 13.5v2.5"],
  },
  transit: {
    fill: "M4.5 6h15v6.5h-15z",
    lines: [
      "M6.5 3.5h11a2 2 0 0 1 2 2V18h-15V5.5a2 2 0 0 1 2-2z",
      "M4.5 12.5h15",
      "M7.5 18v2.5M16.5 18v2.5",
      "M8 15.3h.01M16 15.3h.01",
    ],
  },
  park: {
    fill: "M12 3a6 6 0 0 1 5.6 8.1A4.2 4.2 0 0 1 15.5 16h-7a4.2 4.2 0 0 1-2.1-4.9A6 6 0 0 1 12 3z",
    lines: [
      "M12 3a6 6 0 0 1 5.6 8.1A4.2 4.2 0 0 1 15.5 16h-7a4.2 4.2 0 0 1-2.1-4.9A6 6 0 0 1 12 3z",
      "M12 9.5V21",
      "M12 14l2.8-2.6",
      "M8.5 21h7",
    ],
  },
};

/** One drawing per page, keyed by its address (lib/navigation.ts). */
export const PAGE_DRAWINGS: Record<string, Drawing> = {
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
export function drawingElement(drawing: Drawing, className: string): SVGSVGElement {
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
