import type { BarrierSource, BarrierType } from "./barriers";

// One drawing per barrier type and per source, as 24×24 stroke paths. Shared by React and by the
// map markers, which are built outside React. Always decorative: a text label says the same.

export const BARRIER_TYPE_ICONS: Record<BarrierType, readonly string[]> = {
  // A curb with a sheer drop, and the ramp that should be there as a dashed line.
  missing_curb_ramp: ["M2 8h8v9h12", "M12.5 9.6l2 1.6", "M16.4 12.7l2 1.6"],
  // A paving slab cracked through.
  surface_problem: ["M3 5h18v14H3z", "M13 5l-3 5 4 3-3 6"],
  // A cone standing in the way.
  obstruction: ["M3 20h18", "M6.5 20L11 4h2l4.5 16", "M9.3 10h5.4", "M7.9 15h8.2"],
  // A path that stops, crossed out where it should go on.
  no_sidewalk: ["M7 21v-8h10v8", "M9 4l6 5", "M15 4l-6 5"],
  // A slope with the angle marked.
  steep_slope: ["M2 19h20V6z", "M8 19a7 7 0 0 0-1.4-3"],
};

export const SOURCE_ICONS: Record<BarrierSource, readonly string[]> = {
  community_report: ["M4 5h16v11h-9l-4 4v-4H4z", "M8 10.5h8"],
  city_record: ["M3 20h18", "M4 11l8-6 8 6z", "M6 20v-9M10 20v-9M14 20v-9M18 20v-9"],
  field_verification: [
    "M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13z",
    "M15.4 15.4L21 21",
    "M7.7 10.6l2 2 3.6-3.8",
  ],
  open_map_data: ["M3 6.5l6-2.5 6 2.5 6-2.5v13.5L15 20l-6-2.5L3 20z", "M9 4v13.5M15 6.5V20"],
  project_sidewalk: [
    "M3 7.5h4.5L9 5h6l1.5 2.5H21V19H3z",
    "M12 16.2a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4z",
  ],
};

const SVG_NAMESPACE = "http://www.w3.org/2000/svg";

/** The same drawing as a DOM element, for map markers. */
export function iconElement(paths: readonly string[], className: string): SVGSVGElement {
  const svg = document.createElementNS(SVG_NAMESPACE, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("class", `af-icon ${className}`);
  svg.append(
    ...paths.map((d) => {
      const path = document.createElementNS(SVG_NAMESPACE, "path");
      path.setAttribute("d", d);
      return path;
    }),
  );
  return svg;
}
