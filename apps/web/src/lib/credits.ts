import { SOURCE_DRAWINGS, type Drawing } from "./drawings";

// What the site is made of and on which terms. Facts come from docs/data/ATTRIBUTION.md,
// docs/DATA_CATALOG.md, data/costs/repair_costs.json and each package's own license field.

export type License = {
  readonly name: string;
  readonly href?: string;
  /** What it asks of us, in a few words. */
  readonly asks: string;
};
export type DataSource = {
  readonly name: string;
  readonly href: string;
  readonly by: string;
  readonly drawing: Drawing;
  /** Text colour class for the drawing. */
  readonly tone: string;
  readonly license: License;
  /** What the site uses it for. */
  readonly uses: readonly string[];
  readonly caveat: string;
};

const PUBLIC_DOMAIN: License = { name: "Public domain", asks: "US federal work" };
const HOUSE: Drawing = {
  fill: "M5 11l7-6.5 7 6.5v9H5z",
  lines: ["M3 12.5L12 4l9 8.5", "M5.5 10.5V20h13v-9.5", "M10 20v-5.5h4V20"],
};
const PRICE_TAG: Drawing = {
  fill: "M12.5 3.5H20a.5.5 0 0 1 .5.5v7.5l-9 9-8-8z",
  lines: ["M12.5 3.5H20a.5.5 0 0 1 .5.5v7.5l-9 9-8-8z", "M16.4 7.6h.01", "M9.5 12.5l3 3"],
};
const MAP_SHEET: Drawing = {
  fill: "M9 4l6 2.5V20l-6-2.5z",
  lines: ["M3.5 6.5L9 4l6 2.5L20.5 4v13.5L15 20l-6-2.5L3.5 20z", "M9 4v13.5M15 6.5V20"],
};

export const DATA_SOURCES: readonly DataSource[] = [
  {
    name: "OpenStreetMap",
    href: "https://www.openstreetmap.org/copyright",
    by: "© OpenStreetMap contributors",
    drawing: SOURCE_DRAWINGS.open_map_data,
    tone: "text-source-osm",
    license: {
      name: "ODbL 1.0",
      href: "https://opendatacommons.org/licenses/odbl/1-0/",
      asks: "Credit, share alike",
    },
    uses: [
      "The streets that routes and plans run on",
      "Clinics, schools, shops, stops and parks",
      "Fremont’s barriers, read from map tags",
      "Building shapes of the cities on the home page",
    ],
    caveat: "Mapped by volunteers. Nobody has checked the barriers read from its tags on site.",
  },
  {
    name: "Project Sidewalk",
    href: "https://projectsidewalk.org",
    by: "University of Washington Makeability Lab",
    drawing: SOURCE_DRAWINGS.project_sidewalk,
    tone: "text-source-sidewalk",
    license: {
      name: "CC0 1.0",
      href: "https://creativecommons.org/publicdomain/zero/1.0/",
      asks: "No conditions",
    },
    uses: [
      "Barriers in every city except Fremont",
      "Label counts and the share of each city that is mapped",
    ],
    caveat: "Volunteers label street photos. The labels are not city inspections.",
  },
  {
    name: "2020 Census blocks",
    href: "https://tigerweb.geo.census.gov/",
    by: "US Census Bureau, TIGERweb",
    drawing: HOUSE,
    tone: "text-place-community",
    license: PUBLIC_DOMAIN,
    uses: ["Where trips start, and how many people live there"],
    caveat: "A count per block from 2020. It says nothing about any one person.",
  },
  {
    name: "Cartographic boundaries",
    href: "https://www.census.gov/geographies/mapping-files/time-series/geo/cartographic-boundary.html",
    by: "US Census Bureau, packaged by us-atlas (ISC)",
    drawing: MAP_SHEET,
    tone: "text-muted",
    license: PUBLIC_DOMAIN,
    uses: ["The outline of the states on the home page"],
    caveat: "Simplified for a small picture. Not for measuring.",
  },
  {
    name: "OpenFreeMap",
    href: "https://openfreemap.org",
    by: "OpenFreeMap © OpenMapTiles, data from OpenStreetMap",
    drawing: MAP_SHEET,
    tone: "text-place-transit",
    license: {
      name: "ODbL 1.0",
      href: "https://www.openstreetmap.org/copyright",
      asks: "Credit on the map",
    },
    uses: ["The map drawn behind every marker"],
    caveat: "We recolor its map for the night. Its own credit stays in the corner of each map.",
  },
  {
    name: "Public price lists",
    href: "https://www.sandiego.gov/sites/default/files/accessibility_advisory_board_-_downtown_curb_ramp_presentation_5-11-22.pdf",
    by: "City of San Diego, Louisiana DOTD, City of Sacramento, Osceola County, City of Hapeville and others",
    drawing: PRICE_TAG,
    tone: "text-primary",
    license: { name: "Public record", asks: "Cited, not copied" },
    uses: [
      "What a curb ramp, sidewalk panel or ground joint usually costs, with a low and a high end",
      "What moving a pole or sign, trimming a plant or rebuilding around a fixed object costs",
    ],
    caveat: "Prices vary with the place, the wage rules and the size of the contract.",
  },
];

/** Records the import can take in. No page shows them, so they are listed apart. */
export const WAITING_SOURCES = [
  {
    name: "Curb ramps, Seattle",
    by: "Seattle Department of Transportation, City of Seattle Open Data",
    href: "https://data.seattle.gov/dataset/Curb-Ramps/wraq-yxwb",
    license: "PDDL 1.0",
  },
  {
    name: "ADA curb ramps, Washington, DC",
    by: "District Department of Transportation, Open Data DC",
    href: "https://catalog.data.gov/dataset/ada-curb-ramp",
    license: "CC BY 4.0",
  },
  {
    name: "PLACES, adults with a disability by census tract",
    by: "Centers for Disease Control and Prevention. A modeled estimate, kept with the census blocks.",
    href: "https://data.cdc.gov/d/cwsq-ngmh",
    license: "Public domain",
  },
] as const;

type Tool = { readonly name: string; readonly use: string; readonly license: string };
export const TYPE_AND_CODE: readonly Tool[] = [
  { name: "Hubot Sans", use: "Headlines, by GitHub and Degarism Studio", license: "OFL 1.1" },
  { name: "Mona Sans", use: "The digits in big numbers", license: "OFL 1.1" },
  {
    name: "Atkinson Hyperlegible Next",
    use: "Text, by the Braille Institute, drawn for low vision",
    license: "OFL 1.1",
  },
  { name: "Next.js and React", use: "The site itself", license: "MIT" },
  { name: "MapLibre GL JS", use: "The maps", license: "BSD 3-Clause" },
  { name: "three.js", use: "The 3D cities and streets", license: "MIT" },
  { name: "Motion", use: "Springs, scroll and drawn routes", license: "MIT" },
  { name: "Lenis", use: "The glide when you scroll with a wheel or trackpad", license: "MIT" },
  { name: "Lucide", use: "Small interface icons", license: "ISC" },
  { name: "KokonutUI", use: "Parts of the bell, the toast and the form checks", license: "MIT" },
  { name: "ONNX Runtime Web", use: "Runs the photo model on your device", license: "MIT" },
  {
    name: "TinyCLIP",
    use: "The photo model, © Microsoft. We trained its last step on Project Sidewalk photos whose pages state no license.",
    license: "MIT",
  },
];
