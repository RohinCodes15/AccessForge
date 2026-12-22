import type { Map as MapLibreMap, Marker } from "maplibre-gl";
import { useEffect, useRef } from "react";
import type { LngLat } from "@/lib/barriers";

export type Pin = {
  /** A pin with a new key appears; one whose key is gone leaves; the others are left alone. */
  readonly key: string;
  readonly at: LngLat;
  readonly anchor?: "top" | "bottom";
  /** Builds the marker, told its turn among the pins that appear with it. */
  readonly create: (turn: number, count: number) => HTMLElement;
};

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
  }, [loaded, pins]);
}
