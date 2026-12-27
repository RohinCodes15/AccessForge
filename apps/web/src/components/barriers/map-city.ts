import type { Map as MapLibreMap } from "maplibre-gl";
import type { MapCityLayer, TilePlace } from "@/components/scene/map-city-layer";
import type { SignSpot } from "@/components/scene/map-city-signs";
import type { LngLat } from "@/lib/barriers";
import { PLACE_DRAWINGS } from "@/lib/drawings";
import { hasGraphicsChip } from "@/lib/webgl";
import { contains, indexFootprints, type Footprint } from "./building-footprints";
import { EARTH_M, keyOf, metresIn, placeOf, tilesAround } from "./city-ground";
import type { CityAnswer, CityRequest, StandingLandmark } from "./city-worker";
import { keepClear, markerRooms, whenMarkersSettle, withoutOverlap } from "./label-room";
import { whenTilesKnown, type TileId } from "./landing-tiles";
import {
  BUILDINGS_LAYER,
  BUILDING_OPACITY,
  END_VIEW,
  HEIGHT_SCALE,
  buildingSource,
  layerAboveBuildings,
  riseAt,
} from "./map-flyover";
import {
  DESTINATION_TYPES,
  PLACE_BUILDINGS_LAYER,
  PLACE_TINT,
  type DestinationTypeId,
} from "./place-types";

// Dresses the map's buildings as the home page's night city once the camera is close enough and
// there is a graphics chip to draw them. The plain buildings stay in the style: other layers are
// ordered by them, and they come back wherever the city cannot be drawn.

export const CITY_LAYER = "af-city";
/** From here on the buildings are the city's; further out they are plain. */
export const CITY_ZOOM = 14.4;
const SCREEN_TILE_PX = 512;
/** How much of the view's diagonal is drawn, measured from its middle. */
const REACH = 1.35;
const MOST_TILES = 9;
/** Kept in memory after they left the view, so that going back costs nothing. */
const SPARE_TILES = 6;
const NEAR = { from: 15.2, to: 17 } as const;
/** Two finish the landing's tiles before the camera is down. */
const WORKERS = 2;
/** After this many tiles in a row that did not load, the plain buildings stay. */
const MOST_FAILURES = 3;
/** How high the sign of a stop hangs over the pavement, in metres. */
const STOP_SIGN_M = 1;
/** A sign and the air round it, in pixels. */
const SIGN_ROOM_PX = 46;
/** Signs stop where the buildings start to fade, as a share of how far the city goes. */
const SIGNS_REACH = 0.55;
/** A part this small next to the largest one is a mast or a stairwell, no place for a sign. */
const SIGN_PART_SHARE = 0.12;
/** The parts of a building at least this near to its full height wear its crown. */
const TOP_SHARE = 0.9;

/** A building that holds a place, as the place layers found it. */
export type PlaceBuilding = {
  readonly key: string;
  readonly type: DestinationTypeId;
  readonly pieces: readonly Footprint[];
};
/** A place that stands on the street and not in a building. */
export type Stop = LngLat & { readonly key: string; readonly type: DestinationTypeId };
type MapCity = {
  readonly showPlaces: (places: readonly PlaceBuilding[], stops: readonly Stop[]) => void;
  readonly hideTypes: (types: readonly DestinationTypeId[]) => void;
  readonly light: (key: string | null) => void;
};
const cities = new WeakMap<MapLibreMap, MapCity>();
/** The city drawn on a map, if there is one. */
export const cityOf = (map: MapLibreMap): MapCity | undefined => cities.get(map);

type Loaded = {
  readonly place: TilePlace;
  readonly middles: readonly LngLat[];
  readonly heights: readonly number[];
};

const share = (value: number, from: number, to: number) =>
  Math.min(1, Math.max(0, (value - from) / (to - from)));

/**
 * The map's size on the page. Asked of its canvas, because asking the page itself makes it lay out
 * every marker that has just moved, which in a crowded city costs whole frames.
 */
function screenOf(map: MapLibreMap): { readonly width: number; readonly height: number } {
  const { width, height } = map.getCanvas();
  const ratio = map.getPixelRatio();
  return { width: width / ratio, height: height / ratio };
}

/** How far from the middle of the view the city goes on, in metres. */
function reachOf(map: MapLibreMap, zoom = map.getZoom()): number {
  const { width, height } = screenOf(map);
  const perPixel =
    (EARTH_M * Math.cos((map.getCenter().lat * Math.PI) / 180)) / (SCREEN_TILE_PX * 2 ** zoom);
  return Math.hypot(width, height) * REACH * perPixel;
}

const pictureOf = (type: DestinationTypeId) => DESTINATION_TYPES.findIndex(({ id }) => id === type);

/** Where the sign of a building stands: over the middle of its tallest part of any size. */
function signOf({ key, type, pieces }: PlaceBuilding, origin: TilePlace): SignSpot | null {
  const span = ({ bbox: [west, south, east, north] }: Footprint) => (east - west) * (north - south);
  const widest = Math.max(...pieces.map(span));
  const [main] = pieces
    .filter((piece) => span(piece) >= widest * SIGN_PART_SHARE)
    .toSorted((a, b) => b.height - a.height || span(b) - span(a));
  if (!main) return null;
  const [west, south, east, north] = main.bbox;
  return {
    key,
    ...metresIn(origin, { lng: (west + east) / 2, lat: (south + north) / 2 }),
    height: main.height,
    picture: pictureOf(type),
  };
}

const stopSign = ({ key, type, lng, lat }: Stop, origin: TilePlace): SignSpot => ({
  key,
  ...metresIn(origin, { lng, lat }),
  height: STOP_SIGN_M,
  picture: pictureOf(type),
});

/** Looks up the place whose building is at a spot. A city has thousands of both, so by a grid. */
export function placeFinder(
  places: readonly PlaceBuilding[],
): (spot: LngLat) => PlaceBuilding | undefined {
  // A piece that two places share belongs to the first.
  const owners = new Map(
    places
      .toReversed()
      .flatMap((place) => place.pieces.map((piece): [Footprint, PlaceBuilding] => [piece, place])),
  );
  const index = indexFootprints(places.flatMap(({ pieces }) => pieces));
  return ({ lng, lat }) => {
    const piece = index
      .near([lng, lat, lng, lat])
      .find(
        ({ bbox: [west, south, east, north], polygon }) =>
          lng >= west &&
          lng <= east &&
          lat >= south &&
          lat <= north &&
          contains(polygon[0] ?? [], [lng, lat]),
      );
    return piece && owners.get(piece);
  };
}

/**
 * Draws the city on a map. Call on "style.load", after the place layers. `landing` is where the
 * opening flight goes, so that its tiles are there before the camera is.
 */
export function addCity(
  map: MapLibreMap,
  { landing, isStill }: { readonly landing: LngLat | null; readonly isStill: boolean },
): () => void {
  const sourceId = buildingSource(map);
  if (!sourceId || !map.getLayer(BUILDINGS_LAYER) || !hasGraphicsChip()) return () => {};
  let isGone = false;
  const loaded = new Map<string, Loaded>();
  const asked = new Set<string>();
  let layer: MapCityLayer | null = null;
  let template: string | null = null;
  let isPlain = true;
  let failures = 0;
  /** Counts the tiles that were asked for, so that the workers take turns. */
  let turn = 0;
  let workers: readonly Worker[] = [];
  let places: readonly PlaceBuilding[] = [];
  let placeAt = placeFinder(places);
  let stops: readonly Stop[] = [];
  let hidden: ReadonlySet<DestinationTypeId> = new Set();
  let lit: string | null = null;
  /** The place each building belongs to, by tile. Looked up once; pointing at one is instant. */
  let owners: ReadonlyMap<string, readonly (PlaceBuilding | undefined)[]> = new Map();

  function wanted(): readonly TileId[] {
    if (map.getZoom() >= CITY_ZOOM) return tilesAround(map.getCenter(), reachOf(map), MOST_TILES);
    // On the way down, everything the landing will show: it takes longer than the flight.
    return landing ? tilesAround(landing, reachOf(map, END_VIEW.zoom), MOST_TILES) : [];
  }

  /** The plain buildings go once every tile in view is dressed, and come back further out. */
  function trade(tiles: readonly TileId[]): void {
    const isDressed = map.getZoom() >= CITY_ZOOM && tiles.every((tile) => loaded.has(keyOf(tile)));
    const shouldBePlain = map.getZoom() < CITY_ZOOM || (isPlain && !isDressed);
    if (shouldBePlain === isPlain) return;
    setPlain(shouldBePlain);
    arrangeSigns();
  }
  function setPlain(next: boolean): void {
    isPlain = next;
    const property = "fill-extrusion-opacity";
    map.setPaintProperty(BUILDINGS_LAYER, property, isPlain ? BUILDING_OPACITY : 0);
    // Unseen, but still there to be pointed at.
    if (map.getLayer(PLACE_BUILDINGS_LAYER))
      map.setPaintProperty(PLACE_BUILDINGS_LAYER, property, isPlain ? PLACE_TINT : 0);
  }

  /** Puts up the signs there is room for between the markers, those nearest to the reader first. */
  function arrangeSigns(): void {
    const [origin] = [...loaded.values()].map(({ place }) => place);
    if (!layer || !origin) return;
    const middle = metresIn(origin, map.getCenter());
    const reach = reachOf(map) * SIGNS_REACH;
    const isShown = ({ type }: { readonly type: DestinationTypeId }) =>
      !isPlain && !hidden.has(type);
    const nearestFirst = (spots: readonly SignSpot[]) =>
      layer!
        .projectSigns(
          origin,
          spots.filter(({ x, z }) => Math.hypot(x - middle.x, z - middle.z) < reach),
        )
        .map((sign) => ({ sign, x: sign.at[0], y: sign.at[1], size: SIGN_ROOM_PX }))
        .sort((a, b) => b.y - a.y);
    // There are many more stops than other places, so they get the room that is left.
    const candidates = [
      ...nearestFirst(places.filter(isShown).flatMap((place) => signOf(place, origin) ?? [])),
      ...nearestFirst(stops.filter(isShown).map((stop) => stopSign(stop, origin))),
    ];
    const shown = withoutOverlap(candidates, markerRooms(map)).slice(0, layer.mostSigns);
    // The far ones first, so that a nearer sign covers them.
    layer.showSigns(
      origin,
      shown.toSorted((a, b) => a.y - b.y).map(({ sign }) => sign),
    );
    keepClear(map, "signs", shown);
  }

  const ownersIn = (key: string) => (loaded.get(key)?.middles ?? []).map(placeAt);
  function mark(key: string): void {
    const own = owners.get(key) ?? [];
    const heights = loaded.get(key)?.heights ?? [];
    layer?.mark(key, (building) => {
      const place = own[building];
      if (!place || hidden.has(place.type)) return null;
      const tallest = Math.max(...place.pieces.map((piece) => piece.height));
      return {
        color: DESTINATION_TYPES.findIndex(({ id }) => id === place.type) + 1,
        isLit: place.key === lit,
        isTop: heights[building]! >= tallest * TOP_SHARE,
      };
    });
  }

  function forgetFar(tiles: readonly TileId[]): void {
    const near = new Set(tiles.map(keyOf));
    const spare = [...loaded.keys()].filter((key) => !near.has(key));
    const gone = spare.slice(0, Math.max(0, spare.length - SPARE_TILES));
    gone.forEach((key) => {
      loaded.delete(key);
      asked.delete(key);
      layer?.drop(key);
    });
    if (gone.length) owners = new Map([...owners].filter(([key]) => loaded.has(key)));
  }

  function dress(id: TileId): void {
    const key = keyOf(id);
    const worker = workers[turn % workers.length];
    // A tile that came before the layer would never be drawn.
    if (asked.has(key) || !layer || !template || !worker) return;
    asked.add(key);
    turn += 1;
    worker.postMessage({ id, template } satisfies CityRequest);
  }

  function receive({ id, city }: CityAnswer): void {
    const key = keyOf(id);
    if (!city) {
      // The plain buildings have the same outlines and heights, so they stand in for now.
      asked.delete(key);
      failures += 1;
      setPlain(true);
      arrangeSigns();
      return;
    }
    failures = 0;
    const place = placeOf(id);
    loaded.set(key, { place, middles: city.middles, heights: city.heights });
    layer?.add(place, city.mesh, city.trees, city.heights.length);
    city.standing.forEach((spot) => void raise(place, spot));
    owners = new Map([...owners, [key, ownersIn(key)]]);
    mark(key);
    trade(wanted());
  }

  /** Puts a landmark up once its model has arrived. */
  async function raise(place: TilePlace, spot: StandingLandmark) {
    try {
      const { landmarkParts } = await import("@/components/scene/map-city-landmarks");
      layer?.addLandmark(place, { ...spot, parts: await landmarkParts(spot.id) });
    } catch (error) {
      console.error("A landmark could not be put on the map", error);
    }
  }

  function refresh(): void {
    if (failures >= MOST_FAILURES) return;
    const tiles = wanted();
    tiles.forEach(dress);
    // Further out nothing is in the way, and the reader may come straight back.
    if (map.getZoom() >= CITY_ZOOM) forgetFar(tiles);
    trade(tiles);
  }

  /** Not every map has markers that settle after a move, so the signs are looked after here too. */
  function land(): void {
    refresh();
    arrangeSigns();
  }

  function hire(): Worker {
    const worker = new Worker(new URL("./city-worker.ts", import.meta.url), { type: "module" });
    worker.onmessage = ({ data }: MessageEvent<CityAnswer>) => receive(data);
    worker.onerror = ({ message }) => {
      failures = MOST_FAILURES;
      setPlain(true);
      arrangeSigns();
      console.error("The city's buildings could not be drawn in detail", message);
    };
    return worker;
  }

  async function start(address: string): Promise<void> {
    template = address;
    try {
      const { createMapCityLayer } = await import("@/components/scene/map-city-layer");
      if (isGone) return;
      workers = Array.from({ length: WORKERS }, hire);
      const made = await createMapCityLayer(map, {
        id: CITY_LAYER,
        before: layerAboveBuildings(map),
        placeColors: DESTINATION_TYPES.map(({ hover }) => hover),
        pictures: DESTINATION_TYPES.map(({ id }) => PLACE_DRAWINGS[id].picture),
        isStill,
        viewAt: () => ({
          // Nothing shows until it can take the place of the plain buildings.
          rise: isPlain ? 0 : riseAt(map.getZoom()) * HEIGHT_SCALE,
          near: share(map.getZoom(), NEAR.from, NEAR.to),
          reach: reachOf(map),
          ...screenOf(map),
        }),
      });
      if (isGone) {
        made.remove();
        return;
      }
      layer = made;
      refresh();
      arrangeSigns();
    } catch (error) {
      console.error("The city's buildings could not be drawn in detail", error);
    }
  }
  const forget = whenTilesKnown(map, sourceId, (address) => void start(address));
  map.on("zoom", refresh);
  map.on("moveend", land);
  whenMarkersSettle(map, arrangeSigns);
  cities.set(map, {
    showPlaces(next, nextStops) {
      places = next;
      placeAt = placeFinder(places);
      stops = nextStops;
      owners = new Map([...loaded.keys()].map((key) => [key, ownersIn(key)]));
      loaded.forEach((_, key) => mark(key));
      arrangeSigns();
    },
    hideTypes(types) {
      hidden = new Set(types);
      loaded.forEach((_, key) => mark(key));
      arrangeSigns();
    },
    light(key) {
      if (key === lit) return;
      const touched = [...owners].filter(([, own]) =>
        own.some((place) => place !== undefined && (place.key === key || place.key === lit)),
      );
      lit = key;
      touched.forEach(([tile]) => mark(tile));
    },
  });
  return () => {
    isGone = true;
    workers.forEach((worker) => worker.terminate());
    workers = [];
    forget();
    map.off("zoom", refresh);
    map.off("moveend", land);
    whenMarkersSettle(map, null);
    cities.delete(map);
    layer?.remove();
    layer = null;
  };
}
