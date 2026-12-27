import type { VectorTile, VectorTileFeature, classifyRings } from "@mapbox/vector-tile";
import type { TileBuilding } from "@/components/scene/map-city-mesh";
import type { Greenery, Shape, Way } from "@/components/scene/map-city-trees";
import { BUILDING_SOURCE_LAYER, TRANSPORT_SOURCE_LAYER } from "./map-flyover";

// Reads what the maps' city needs from a decoded basemap tile (OpenMapTiles layers), in metres from
// the tile's north-west corner.

type Classify = typeof classifyRings;
type Point = readonly [number, number];
type Spot = { readonly x: number; readonly z: number; readonly clearM: number };

const PARK_SUBCLASSES = new Set(["park", "garden", "recreation_ground", "village_green"]);
/** Metres kept clear on either side of the middle of a road, by its class. */
const WAY_HALF: Readonly<Record<string, number>> = {
  motorway: 14,
  trunk: 12,
  primary: 11,
  secondary: 9,
  tertiary: 8,
  minor: 7,
  rail: 6,
};
const NARROW_WAY_HALF = 3;

function* featuresOf(tile: VectorTile, name: string): Generator<VectorTileFeature> {
  const layer = tile.layers[name];
  for (let index = 0; index < (layer?.length ?? 0); index += 1) yield layer!.feature(index);
}

/** The shapes of a tile. Buildings are read one by one, because there can be thousands. */
export function readTile(tile: VectorTile, size: number, classify: Classify) {
  const shapesOf = (feature: VectorTileFeature): readonly Shape[] => {
    const metres = size / feature.extent;
    return classify(feature.loadGeometry()).map((rings) =>
      // The first point comes again at the end of every ring.
      rings.map((ring) => ring.slice(0, -1).map(({ x, y }): Point => [x * metres, y * metres])),
    );
  };

  function* buildings(): Generator<TileBuilding> {
    for (const feature of featuresOf(tile, BUILDING_SOURCE_LAYER)) {
      // Outlines that only wrap a building's detailed parts would hide them.
      if (feature.properties.hide_3d) continue;
      const height = Number(feature.properties.render_height ?? 0);
      const base = Number(feature.properties.render_min_height ?? 0);
      if (height <= base) continue;
      for (const rings of shapesOf(feature)) yield { rings, height, base };
    }
  }

  function greenery(): Greenery {
    const cover = [...featuresOf(tile, "landcover")];
    const ways = [...featuresOf(tile, TRANSPORT_SOURCE_LAYER)].flatMap((feature): Way[] => {
      if (feature.type !== 2 || feature.properties.brunnel === "tunnel") return [];
      const half = WAY_HALF[String(feature.properties.class)] ?? NARROW_WAY_HALF;
      const metres = size / feature.extent;
      return feature
        .loadGeometry()
        .map((line) => ({ half, points: line.map(({ x, y }): Point => [x * metres, y * metres]) }));
    });
    return {
      parks: cover
        .filter(({ properties }) => PARK_SUBCLASSES.has(String(properties.subclass)))
        .flatMap(shapesOf),
      woods: cover.filter(({ properties }) => properties.class === "wood").flatMap(shapesOf),
      water: [...featuresOf(tile, "water")].flatMap(shapesOf),
      buildings: [...buildings()].map(({ rings }) => rings),
      ways,
    };
  }
  return { buildings, greenery };
}

/** Leaves out the mapped buildings that a landmark's own model stands in for. */
export function* clearOf(
  buildings: Iterable<TileBuilding>,
  spots: readonly Spot[],
): Generator<TileBuilding> {
  for (const building of buildings) {
    const outline = building.rings[0] ?? [];
    const mean = (axis: 0 | 1) =>
      outline.reduce((sum, point) => sum + point[axis], 0) / (outline.length || 1);
    if (spots.every(({ x, z, clearM }) => Math.hypot(mean(0) - x, mean(1) - z) >= clearM))
      yield building;
  }
}
