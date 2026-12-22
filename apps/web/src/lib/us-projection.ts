import type { LngLat } from "./barriers";

// Where a coordinate is on the map of the United States: Albers equal-area conic with the usual
// parallels for the 48 states. scripts/build-us-map.mjs draws the outline with this same function.
// shortcut: 48 states only, add insets when a city in Alaska or Hawaii joins.

export const US_MAP = { width: 960, height: 600 } as const;
const SCALE = 1260;
const DEGREE = Math.PI / 180;
const SOUTH = 29.5 * DEGREE;
const NORTH = 45.5 * DEGREE;
const MIDDLE = { lng: -96 * DEGREE, lat: 38 * DEGREE };
const CONE = (Math.sin(SOUTH) + Math.sin(NORTH)) / 2;
const SPAN = Math.cos(SOUTH) ** 2 + 2 * CONE * Math.sin(SOUTH);
const radius = (lat: number) => Math.sqrt(SPAN - 2 * CONE * Math.sin(lat)) / CONE;

export function usPoint({ lng, lat }: LngLat): readonly [x: number, y: number] {
  const angle = CONE * (lng * DEGREE - MIDDLE.lng);
  const reach = radius(lat * DEGREE);
  return [
    US_MAP.width / 2 + SCALE * reach * Math.sin(angle),
    US_MAP.height / 2 + SCALE * (reach * Math.cos(angle) - radius(MIDDLE.lat)),
  ];
}
