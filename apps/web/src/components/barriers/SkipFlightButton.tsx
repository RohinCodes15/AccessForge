"use client";

import type { Map as MapLibreMap } from "maplibre-gl";
import { useLayoutEffect, useRef } from "react";

/** Shown while the opening camera move plays; lands the map at once. */
export function SkipFlightButton({
  map,
  onSkip,
}: {
  readonly map: MapLibreMap;
  readonly onSkip: () => void;
}) {
  const buttonRef = useRef<HTMLButtonElement>(null);
  // The button leaves when the flight ends. Focus it held moves to the map, not to the page top.
  useLayoutEffect(() => {
    const button = buttonRef.current;
    return () => {
      if (document.activeElement === button) map.getCanvas().focus({ preventScroll: true });
    };
  }, [map]);
  return (
    <button
      ref={buttonRef}
      type="button"
      onClick={onSkip}
      // In the middle of the map that a docked panel leaves free, clear of the credits below it.
      className="af-button absolute right-0 bottom-16 left-(--map-inset,0px) mx-auto w-fit bg-ink text-canvas shadow-lift"
    >
      Skip animation
    </button>
  );
}
