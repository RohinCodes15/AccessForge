import type { GeoJSONSource, Map as MapLibreMap } from "maplibre-gl";

// Markers stand above the map, where its labels cannot see them. This keeps an invisible picture of
// the same size under each one, so the map moves or hides the names that would be covered.

/** A square on the screen that names stay out of: its middle and its width in pixels. */
export type Room = { readonly x: number; readonly y: number; readonly size: number };
type Owner = "markers" | "signs";
type Rooms = {
  readonly taken: ReadonlyMap<Owner, readonly Room[]>;
  readonly onMarkers: (() => void) | null;
};

const ROOM = "af-label-room";
const IMAGE_PX = 8;
const NONE: Rooms = { taken: new Map(), onMarkers: null };
const roomsOf = new WeakMap<MapLibreMap, Rooms>();

/** Call on "style.load", after every other layer: the last layer chooses its places first. */
export function addLabelRoom(map: MapLibreMap): void {
  map.addImage(ROOM, {
    width: IMAGE_PX,
    height: IMAGE_PX,
    data: new Uint8Array(IMAGE_PX * IMAGE_PX * 4),
  });
  map.addSource(ROOM, { type: "geojson", data: { type: "FeatureCollection", features: [] } });
  map.addLayer({
    id: ROOM,
    type: "symbol",
    source: ROOM,
    layout: {
      "icon-image": ROOM,
      "icon-size": ["/", ["get", "size"], IMAGE_PX],
      "icon-padding": 0,
      "icon-allow-overlap": true,
      "icon-pitch-alignment": "viewport",
    },
  });
}

/** Keeps names out of these squares until told otherwise. Call whenever the view has settled. */
export function keepClear(map: MapLibreMap, owner: Owner, rooms: readonly Room[]): void {
  const before = roomsOf.get(map) ?? NONE;
  const taken = new Map([...before.taken, [owner, rooms]]);
  roomsOf.set(map, { ...before, taken });
  map.getSource<GeoJSONSource>(ROOM)?.setData({
    type: "FeatureCollection",
    features: [...taken.values()].flat().map(({ x, y, size }) => {
      const { lng, lat } = map.unproject([x, y]);
      return {
        type: "Feature",
        properties: { size },
        geometry: { type: "Point", coordinates: [lng, lat] },
      };
    }),
  });
  if (owner === "markers") before.onMarkers?.();
}

/** The squares the markers stand in. */
export const markerRooms = (map: MapLibreMap): readonly Room[] =>
  roomsOf.get(map)?.taken.get("markers") ?? [];

/** Runs each time the markers have found their places. */
export function whenMarkersSettle(map: MapLibreMap, run: (() => void) | null): void {
  roomsOf.set(map, { ...(roomsOf.get(map) ?? NONE), onMarkers: run });
}

const isApart = (a: Room, b: Room): boolean => {
  const need = (a.size + b.size) / 2;
  return Math.abs(a.x - b.x) >= need || Math.abs(a.y - b.y) >= need;
};

/** Those of the squares that touch neither `taken` nor one another. The first ones win. */
export function withoutOverlap<Item extends Room>(
  items: readonly Item[],
  taken: readonly Room[],
): readonly Item[] {
  return items.reduce<readonly Item[]>(
    (kept, item) =>
      [...taken, ...kept].every((other) => isApart(item, other)) ? [...kept, item] : kept,
    [],
  );
}
