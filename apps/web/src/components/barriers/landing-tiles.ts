import type { VectorTile } from "@mapbox/vector-tile";
import type { Geometry } from "geojson";
import type { GeoJSONFeature, Map as MapLibreMap, VectorTileSource } from "maplibre-gl";
import type { LngLat } from "@/lib/barriers";
import { BUILDING_SOURCE_LAYER, buildingSource } from "./map-flyover";

// Basemap tiles list hospitals, schools, and shops only at close zooms, so a camera stopped on
// its way down would never load them. These are the tiles around the landing point, fetched
// straight away, wherever the camera is. The map asks for the same URLs when it lands, so the
// browser cache serves them the second time.

export const POI_SOURCE_LAYER = "poi";
/** First zoom whose tiles hold every place. */
export const LANDING_ZOOM = 14;
const TILE_PIXELS = 512;

/** The parts of a basemap feature that the place layers read. */
export type TileFeature = Pick<GeoJSONFeature, "properties" | "_x" | "_y" | "_z"> & {
  toJSON(): { readonly geometry: Geometry };
};
export type TileId = { readonly x: number; readonly y: number };
export type LandingTile = TileId & {
  /** West, south, east, north. */
  readonly bounds: [number, number, number, number];
  readonly buildings: readonly TileFeature[];
  readonly pois: readonly TileFeature[];
};

/** The two-by-two block of tiles whose middle is nearest to `center`. */
export function landingTileIds({ lng, lat }: LngLat): readonly TileId[] {
  const count = 2 ** LANDING_ZOOM;
  const column = ((lng + 180) / 360) * count;
  const row = ((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2) * count;
  const [x, y] = [Math.round(column), Math.round(row)];
  return [x - 1, x].flatMap((tileX) => [y - 1, y].map((tileY) => ({ x: tileX, y: tileY })));
}

/** Whether one of the two holds the other. Past the landing zoom the map cuts tiles into slices. */
function isSameGround(tile: TileId, { x, y, z }: TileId & { readonly z: number }): boolean {
  const levels = z - LANDING_ZOOM;
  return levels >= 0
    ? x >> levels === tile.x && y >> levels === tile.y
    : tile.x >> -levels === x && tile.y >> -levels === y;
}

/**
 * The tiles that are on screen but that the map, whose own features are `live`, has not loaded in
 * this detail. The view's bounding box will not do: tilted, it takes in tiles nobody can see.
 */
export function missingTiles(
  map: MapLibreMap,
  tiles: readonly LandingTile[],
  live: readonly TileFeature[],
): readonly LandingTile[] {
  if (!tiles.length) return [];
  const onScreen = map.coveringTiles({ tileSize: TILE_PIXELS });
  const detailed = live.filter(({ _z }) => _z >= LANDING_ZOOM);
  return tiles.filter(
    (tile) =>
      onScreen.some(({ canonical }) => isSameGround(tile, canonical)) &&
      !detailed.some(({ _x, _y, _z }) => isSameGround(tile, { x: _x, y: _y, z: _z })),
  );
}

function tileBounds({ x, y }: TileId): LandingTile["bounds"] {
  const count = 2 ** LANDING_ZOOM;
  const lng = (column: number) => (column / count) * 360 - 180;
  const lat = (row: number) =>
    (Math.atan(Math.sinh(Math.PI * (1 - (2 * row) / count))) * 180) / Math.PI;
  return [lng(x), lat(y + 1), lng(x + 1), lat(y)];
}

/** One basemap tile at the landing zoom, decoded. */
export async function fetchTile(
  template: string,
  { x, y }: TileId,
  signal: AbortSignal,
): Promise<VectorTile> {
  // The decoders MapLibre itself is built with; it does not export them.
  const [{ VectorTile: Tile }, { PbfReader }, response] = await Promise.all([
    import("@mapbox/vector-tile"),
    import("pbf"),
    fetch(
      template
        .replace("{z}", String(LANDING_ZOOM))
        .replace("{x}", String(x))
        .replace("{y}", String(y)),
      { signal },
    ),
  ]);
  if (!response.ok) throw new Error(`Map tile request failed with ${response.status}.`);
  return new Tile(new PbfReader(await response.arrayBuffer()));
}

function landingTile({ layers }: VectorTile, { x, y }: TileId): LandingTile {
  const featuresOf = (name: string): TileFeature[] => {
    const layer = layers[name];
    return Array.from({ length: layer?.length ?? 0 }, (_, index) => {
      const feature = layer!.feature(index);
      // Thousands of outlines take whole frames, and most are never asked for.
      let geometry: Geometry | undefined;
      return {
        properties: feature.properties,
        _x: x,
        _y: y,
        _z: LANDING_ZOOM,
        toJSON: () => ({
          geometry: (geometry ??= feature.toGeoJSON(x, y, LANDING_ZOOM).geometry),
        }),
      };
    });
  };
  return {
    x,
    y,
    bounds: tileBounds({ x, y }),
    buildings: featuresOf(BUILDING_SOURCE_LAYER),
    pois: featuresOf(POI_SOURCE_LAYER),
  };
}

/** Calls back with the address of the basemap's tiles once it is known. Returns a cleanup. */
export function whenTilesKnown(
  map: MapLibreMap,
  sourceId: string,
  onKnown: (template: string) => void,
): () => void {
  // The basemap names its tile URLs in a file of its own, which can arrive after the style.
  const start = () => {
    const template = map.getSource<VectorTileSource>(sourceId)?.tiles?.[0];
    if (!template) return;
    map.off("sourcedata", start);
    onKnown(template);
  };
  map.on("sourcedata", start);
  start();
  return () => map.off("sourcedata", start);
}

/** Fetches the tiles around `center` whatever the camera does. Returns a cleanup. */
export function loadLandingTiles(
  map: MapLibreMap,
  center: LngLat,
  onLoad: (tiles: readonly LandingTile[]) => void,
): () => void {
  const sourceId = buildingSource(map);
  if (!sourceId) return () => {};
  const controller = new AbortController();
  const forget = whenTilesKnown(map, sourceId, (template) => {
    Promise.all(
      landingTileIds(center).map(async (id) =>
        landingTile(await fetchTile(template, id, controller.signal), id),
      ),
    )
      .then((tiles) => {
        if (!controller.signal.aborted) onLoad(tiles);
      })
      .catch((error: unknown) => {
        // The map still colours places from its own tiles once it is zoomed in.
        if (!controller.signal.aborted)
          console.error("Places near the landing did not load", error);
      });
  });
  return () => {
    controller.abort();
    forget();
  };
}
