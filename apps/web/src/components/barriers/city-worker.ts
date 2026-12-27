import { classifyRings } from "@mapbox/vector-tile";
import { LANDMARK_SPOTS, type LandmarkSpot } from "@/components/scene/map-city-landmarks";
import { blockMesh, type BlockMesh } from "@/components/scene/map-city-mesh";
import { treeSpots } from "@/components/scene/map-city-trees";
import type { LngLat } from "@/lib/barriers";
import { metresIn, middleOf, placeOf } from "./city-ground";
import { clearOf, readTile } from "./city-tile";
import { fetchTile, type TileId } from "./landing-tiles";

// Turns basemap tiles into the maps' city, away from the page: thousands of buildings are a lot of
// work, and the map keeps moving meanwhile. MapLibre asks for the same tiles, so the browser's
// cache has most of them already.

export type StandingLandmark = LandmarkSpot & { readonly x: number; readonly z: number };
export type CityRequest = { readonly id: TileId; readonly template: string };
export type CityTile = {
  readonly mesh: Omit<BlockMesh, "buildings">;
  readonly trees: Float32Array;
  /** A spot in each building and its height, by its number. */
  readonly middles: readonly LngLat[];
  readonly heights: readonly number[];
  readonly standing: readonly StandingLandmark[];
};
/** Without a city when the tile could not be loaded. */
export type CityAnswer = { readonly id: TileId; readonly city: CityTile | null };

async function cityTile({ id, template }: CityRequest): Promise<CityTile> {
  const tile = await fetchTile(template, id, new AbortController().signal);
  const place = placeOf(id);
  const standing = LANDMARK_SPOTS.map((spot) => ({ ...spot, ...metresIn(place, spot) })).filter(
    ({ x, z }) => x >= 0 && z >= 0 && x < place.size && z < place.size,
  );
  const { buildings, greenery } = readTile(tile, place.size, classifyRings);
  const { buildings: kept, ...mesh } = blockMesh(clearOf(buildings(), standing), place.size, [
    place.x / place.metre,
    place.y / place.metre,
  ]);
  return {
    mesh,
    trees: treeSpots(greenery(), place.size),
    middles: kept.map((building) => middleOf(building, place)),
    heights: kept.map(({ height }) => height),
    standing,
  };
}

const post = (answer: CityAnswer, transfer: Transferable[]) =>
  self.postMessage(answer, { transfer });

self.onmessage = async ({ data }: MessageEvent<CityRequest>) => {
  try {
    const city = await cityTile(data);
    const { place, facing, wall, index } = city.mesh;
    post({ id: data.id, city }, [
      place.buffer,
      facing.buffer,
      wall.buffer,
      index.buffer,
      city.trees.buffer,
    ]);
  } catch (error) {
    console.error("A part of the city could not be drawn in detail", error);
    post({ id: data.id, city: null }, []);
  }
};
