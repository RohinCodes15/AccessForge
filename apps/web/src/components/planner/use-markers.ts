import type { Map as MapLibreMap, Marker } from "maplibre-gl";
import { useEffect, useRef } from "react";
import { keepClear, type Room } from "@/components/barriers/label-room";
import type { LngLat } from "@/lib/barriers";
import { pushApart } from "./push-apart";

export type Pin = {
  /** A pin with a new key appears; one whose key is gone leaves; the others are left alone. */
  readonly key: string;
  readonly at: LngLat;
  readonly anchor?: "top" | "bottom";
  /** Builds the marker, told its turn among the pins that appear with it. */
  readonly create: (turn: number, count: number) => HTMLElement;
};

/** Air between two pins, in pixels. */
const PIN_GAP_PX = 3;

/** Pins that lie on their spot step aside for one another. Those that point at it stay put. */
function spread(map: MapLibreMap, pins: readonly Pin[], shown: ReadonlyMap<string, Marker>): void {
  const flat = pins.flatMap(({ key, anchor }) => (anchor ? [] : (shown.get(key) ?? [])));
  // The most numerous kind is the smallest, and larger ones may touch it.
  const width = Math.min(...flat.map((marker) => marker.getElement().offsetWidth));
  const spots = flat.map((marker) => map.project(marker.getLngLat()));
  pushApart(spots, width + PIN_GAP_PX).forEach(({ x, y }, index) =>
    flat[index]!.setOffset([x - spots[index]!.x, y - spots[index]!.y]),
  );
}

/** The square on the screen a pin stands in: over its spot, or on it when it has no anchor. */
function roomOf(map: MapLibreMap, marker: Marker, anchor: Pin["anchor"]): Room {
  const { x, y } = map.project(marker.getLngLat());
  const aside = marker.getOffset();
  const { offsetWidth: width, offsetHeight: height } = marker.getElement();
  const lift = anchor === "bottom" ? -height / 2 : anchor === "top" ? height / 2 : 0;
  return { x: x + aside.x, y: y + aside.y + lift, size: Math.max(width, height) };
}

/** Keeps the map's markers in step with `pins`, so what stays on the map never blinks. */
export function useMarkers(
  loaded: { readonly map: MapLibreMap; readonly MarkerClass: typeof Marker } | null,
  pins: readonly Pin[],
): void {
  const shownRef = useRef(new Map<string, Marker>());
  useEffect(() => {
    const shown = shownRef.current;
    return () => {
      shown.forEach((marker) => marker.remove());
      shown.clear();
    };
  }, [loaded]);
  useEffect(() => {
    if (!loaded) return;
    const shown = shownRef.current;
    const wanted = new Set(pins.map(({ key }) => key));
    [...shown]
      .filter(([key]) => !wanted.has(key))
      .forEach(([key, marker]) => {
        marker.remove();
        shown.delete(key);
      });
    const added = pins.filter(({ key }) => !shown.has(key));
    added.forEach(({ key, at, anchor, create }, turn) => {
      const marker = new loaded.MarkerClass({ element: create(turn, added.length), anchor })
        .setLngLat([at.lng, at.lat])
        .addTo(loaded.map);
      shown.set(key, marker);
    });
    const { map } = loaded;
    const settle = () => {
      spread(map, pins, shown);
      keepClear(
        map,
        "markers",
        pins.flatMap(({ key, anchor }) => {
          const marker = shown.get(key);
          return marker ? [roomOf(map, marker, anchor)] : [];
        }),
      );
    };
    settle();
    map.on("moveend", settle);
    return () => void map.off("moveend", settle);
  }, [loaded, pins]);
}
