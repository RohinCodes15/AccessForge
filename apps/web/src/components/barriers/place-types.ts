import type { ExpressionSpecification } from "maplibre-gl";

// Places an accessible trip has to end at, grouped by the OpenStreetMap `poi` classes they cover.
// A building holding one of these places is coloured by type, the whole footprint at once.
// `color` is the building at night, `hover` the same hue lit up, so pointing at a building never
// changes its meaning. The lit shades match the place icons (--color-place-* in styles/tokens.css).
export const DESTINATION_TYPES = [
  {
    id: "health",
    label: "Healthcare",
    color: "#8f4d61",
    hover: "#ff93a8",
    classes: ["hospital", "pharmacy", "dentist", "doctors"],
  },
  {
    id: "education",
    label: "Schools",
    color: "#426da3",
    hover: "#8abaff",
    classes: ["school", "college", "kindergarten"],
  },
  {
    id: "community",
    label: "Libraries and civic",
    color: "#745c9e",
    hover: "#cfaeff",
    classes: ["library", "town_hall", "post"],
  },
  { id: "food", label: "Groceries", color: "#6b833c", hover: "#c0e36e", classes: ["grocery"] },
  {
    id: "transit",
    label: "Transit stops",
    color: "#9db6bf",
    hover: "#ffffff",
    classes: ["bus", "railway"],
  },
] as const;

export type DestinationType = (typeof DESTINATION_TYPES)[number];
export type DestinationTypeId = DestinationType["id"];

const CLASS_TO_TYPE = new Map<string, DestinationType>(
  DESTINATION_TYPES.flatMap((type) => type.classes.map((name) => [name, type] as const)),
);
export const PLACE_CLASSES = [...CLASS_TO_TYPE.keys()];
const POST_OFFICE_NAME = /post office|\busps\b|postal service/i;

/** The type of a basemap place, or undefined when it is not one of ours. */
export function placeType(
  properties: Readonly<Record<string, unknown>> | null,
): DestinationType | undefined {
  const placeClass = String(properties?.class ?? "");
  // The basemap files bookshops under "library", and shipping shops, post boxes and parcel
  // lockers under "post". Shipping shops even share the post office tag, so only the name tells.
  if (placeClass === "library" && properties?.subclass !== "library") return undefined;
  if (
    placeClass === "post" &&
    !(
      properties?.subclass === "post_office" && POST_OFFICE_NAME.test(String(properties.name ?? ""))
    )
  )
    return undefined;
  return CLASS_TO_TYPE.get(placeClass);
}

/** Feature-state key set on the place under the pointer. */
export const HOVER_STATE = "hover";
const FALLBACK_COLOR = "#5b7782";

// The spec's tuple types cannot express a spread of label/value pairs, hence the cast.
function matchType(pick: (type: DestinationType) => string): ExpressionSpecification {
  return [
    "match",
    ["get", "type"],
    ...DESTINATION_TYPES.flatMap((type) => [type.id, pick(type)]),
    FALLBACK_COLOR,
  ] as unknown as ExpressionSpecification;
}

/** A place's colour from its `type` property: lit up while pointed at. */
export const PLACE_COLOR: ExpressionSpecification = [
  "case",
  ["boolean", ["feature-state", HOVER_STATE], false],
  matchType((type) => type.hover),
  matchType((type) => type.color),
];
