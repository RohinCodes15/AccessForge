/**
 * A demo city's middle as small 3D data: real building outlines and streets from OpenStreetMap
 * (scripts/build-city-models.mjs writes the files). Coordinates are decimetres east and north of
 * `center`. Heights are in metres; a building with no mapped height gets a low default, so these
 * are for pictures and never for measuring.
 */
export type CityModel = {
  readonly slug: string;
  readonly center: { readonly lng: number; readonly lat: number };
  /** Everything further out than this many metres is left out. */
  readonly radius: number;
  /** [height, base, x0, y0, x1, y1, …], the outline counter-clockwise. */
  readonly buildings: readonly (readonly number[])[];
  /** [width class 1 to 3, x0, y0, x1, y1, …]. */
  readonly streets: readonly (readonly number[])[];
};

export const DECIMETRES = 10;
/** The same figure scripts/build-city-models.mjs uses. */
export const METRES_PER_DEGREE = 111_320;
/** Values before the outline in a building row. */
const OUTLINE_START = 2;

export function cityModelUrl(slug: string): string {
  return `/city-models/${slug}.json`;
}

/** The outline of a building row as [x, y] pairs in decimetres. */
export function outline(building: readonly number[]): readonly (readonly [number, number])[] {
  const points: [number, number][] = [];
  for (let index = OUTLINE_START; index + 1 < building.length; index += 2) {
    points.push([building[index]!, building[index + 1]!]);
  }
  return points;
}

/** Where a coordinate is in a city's model: metres east and south of its middle. */
export function modelPoint(
  center: CityModel["center"],
  { lng, lat }: CityModel["center"],
): readonly [number, number] {
  const lngMetres = METRES_PER_DEGREE * Math.cos((center.lat * Math.PI) / 180);
  return [(lng - center.lng) * lngMetres, -(lat - center.lat) * METRES_PER_DEGREE];
}
