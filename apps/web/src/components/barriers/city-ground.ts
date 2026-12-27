import type { TileBuilding } from "@/components/scene/map-city-mesh";
import type { TilePlace } from "@/components/scene/map-city-layer";
import type { LngLat } from "@/lib/barriers";
import { LANDING_ZOOM, type TileId } from "./landing-tiles";

// Where the maps' city stands: basemap tiles at one zoom, and metres counted from their corners.

export const EARTH_M = 40_075_016.686;
export const keyOf = ({ x, y }: TileId) => `${x}/${y}`;
const COUNT = 2 ** LANDING_ZOOM;
const latAt = (row: number) =>
  (Math.atan(Math.sinh(Math.PI * (1 - (2 * row) / COUNT))) * 180) / Math.PI;

/** Where a tile lies, and how wide it is in metres. */
export function placeOf({ x, y }: TileId): TilePlace {
  const around = EARTH_M * Math.cos((latAt(y + 0.5) * Math.PI) / 180);
  return {
    key: keyOf({ x, y }),
    x: x / COUNT,
    y: y / COUNT,
    metre: 1 / around,
    size: around / COUNT,
  };
}

/** Metres east and south of a tile's corner. */
export function metresIn(
  { x, y, metre }: TilePlace,
  { lng, lat }: LngLat,
): { x: number; z: number } {
  const row = (1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2;
  return { x: ((lng + 180) / 360 - x) / metre, z: (row - y) / metre };
}

/** The basemap tiles within `reach` metres of a spot, nearest first. */
export function tilesAround({ lng, lat }: LngLat, reach: number, most: number): readonly TileId[] {
  const around = (EARTH_M * Math.cos((lat * Math.PI) / 180)) / COUNT;
  const column = ((lng + 180) / 360) * COUNT;
  const row = ((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2) * COUNT;
  const span = Math.ceil(reach / around);
  const steps = Array.from({ length: span * 2 + 1 }, (_, index) => index - span);
  const away = ({ x, y }: TileId) =>
    Math.hypot(Math.max(x - column, 0, column - x - 1), Math.max(y - row, 0, row - y - 1)) * around;
  return steps
    .flatMap((down) =>
      steps.map((right) => ({ x: Math.floor(column) + right, y: Math.floor(row) + down })),
    )
    .filter((tile) => tile.x >= 0 && tile.y >= 0 && tile.x < COUNT && tile.y < COUNT)
    .map((tile) => ({ tile, away: away(tile) }))
    .filter((item) => item.away < reach)
    .sort((a, b) => a.away - b.away)
    .slice(0, most)
    .map(({ tile }) => tile);
}

/** A point well inside most buildings: the middle of the corners, as a place on the globe. */
export function middleOf({ rings }: TileBuilding, { x, y, metre }: TilePlace): LngLat {
  const outline = rings[0]!;
  const mean = (axis: 0 | 1) =>
    outline.reduce((sum, point) => sum + point[axis], 0) / outline.length;
  return {
    lng: (x + mean(0) * metre) * 360 - 180,
    lat: latAt((y + mean(1) * metre) * COUNT),
  };
}
