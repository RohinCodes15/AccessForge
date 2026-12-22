"use client";

import type { Map as MapLibreMap, Marker } from "maplibre-gl";
import { animate } from "motion";
import { useEffect, useEffectEvent } from "react";
import { MOTION_DURATION_S } from "@/components/motion/motion-tokens";
import { usePrefersReducedMotion } from "@/components/motion/use-prefers-reduced-motion";
import type { LngLat } from "@/lib/barriers";
import { PAGE_DRAWINGS, drawingElement } from "@/lib/drawings";

const PIN_DROP_PX = 36;

type Props = {
  readonly map: MapLibreMap;
  readonly MarkerClass: typeof Marker;
  readonly location: LngLat | null;
  readonly onSelect: (location: LngLat) => void;
};

export function MapLocationSelection({ map, MarkerClass, location, onSelect }: Props) {
  const select = useEffectEvent((point: LngLat) => onSelect({ lat: point.lat, lng: point.lng }));
  useEffect(() => {
    const choose = (event: { lngLat: LngLat }) => select(event.lngLat);
    map.on("click", choose);
    return () => {
      map.off("click", choose);
    };
  }, [map]);
  const reduceMotion = usePrefersReducedMotion();
  useEffect(() => {
    if (!location) return;
    // MapLibre owns the outer element's transform for positioning, so the drop moves an inner pin.
    const element = document.createElement("div");
    element.setAttribute("role", "img");
    element.setAttribute("aria-label", "Selected report location");
    const pin = document.createElement("span");
    pin.className =
      "af-pulse flex size-11 items-center justify-center rounded-full bg-lamp text-on-lamp shadow-lift";
    pin.append(drawingElement(PAGE_DRAWINGS["/barriers"]!, "size-6"));
    element.append(pin);
    const marker = new MarkerClass({ element }).setLngLat([location.lng, location.lat]).addTo(map);
    // One drop per chosen point; under reduced motion the pin is simply there.
    const drop = reduceMotion
      ? null
      : animate(
          pin,
          { y: [-PIN_DROP_PX, 0], opacity: [0, 1] },
          { type: "spring", visualDuration: MOTION_DURATION_S.interactive, bounce: 0.45 },
        );
    return () => {
      drop?.stop();
      marker.remove();
    };
  }, [map, MarkerClass, location, reduceMotion]);
  return (
    <button
      type="button"
      className="af-button absolute bottom-12 left-3 min-h-11 bg-ink px-5 text-small text-canvas shadow-lift sm:bottom-3"
      onClick={() => onSelect(map.getCenter())}
    >
      Use map center
    </button>
  );
}
