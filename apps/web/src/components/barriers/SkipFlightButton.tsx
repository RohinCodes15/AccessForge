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
      // Clear of the legend, attribution, and "Use map center" along the bottom edge.
      className="af-button-secondary absolute inset-x-0 bottom-16 mx-auto w-fit shadow-lift"
    >
      Skip animation
    </button>
  );
}
