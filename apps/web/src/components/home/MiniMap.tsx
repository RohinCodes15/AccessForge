"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import type { Map as MapLibreMap } from "maplibre-gl";
import { useEffect, useRef, useState } from "react";
import { paintNight } from "@/components/barriers/map-night";
import { pointBounds } from "@/components/barriers/use-map-instance";
import { usePrefersReducedMotion } from "@/components/motion/use-prefers-reduced-motion";
import type { CityOption } from "@/lib/city-search";
import { basemap } from "@/lib/basemap";
import { loadMapLibre } from "@/lib/load-maplibre";
import { STAGE_COLORS } from "@/lib/stage-colors";

const BASEMAP = basemap(process.env.NEXT_PUBLIC_MAPTILER_KEY);
const FAR_ZOOM = 11;
const NEAR_ZOOM = 15;
/** Pixels kept clear of marks: the credit runs along the top. */
const MARGIN = { top: 56, right: 20, bottom: 20, left: 20 } as const;
const DIVE_MS = 1600;

/** The real map of a city, diving in from above. A picture only: the card itself is the link. */
export function MiniMap({ city }: { readonly city: CityOption }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [isReady, setIsReady] = useState(false);
  const isStill = usePrefersReducedMotion();
  const { center, points, barrierCount } = city;

  useEffect(() => {
    let isCancelled = false;
    let map: MapLibreMap | undefined;
    loadMapLibre()
      .then(({ AttributionControl, Map }) => {
        if (isCancelled || !containerRef.current) return;
        const opened = new Map({
          container: containerRef.current,
          style: BASEMAP.styleUrl,
          center: [center.lng, center.lat],
          zoom: FAR_ZOOM,
          interactive: false,
          attributionControl: false,
        });
        map = opened;
        // The city's name and count stand at the foot of the card, so the credit goes to the top.
        opened.addControl(new AttributionControl({ compact: false }), "top-left");
        opened.once("style.load", () => {
          paintNight(opened);
          opened.addSource("af-points", {
            type: "geojson",
            data: { type: "MultiPoint", coordinates: points.map(([lng, lat]) => [lng, lat]) },
          });
          opened.addLayer({
            id: "af-points",
            type: "circle",
            source: "af-points",
            paint: {
              "circle-radius": 5,
              "circle-color": barrierCount ? STAGE_COLORS.error : STAGE_COLORS["place-transit"],
              "circle-stroke-color": STAGE_COLORS.well,
              "circle-stroke-width": 1.5,
            },
          });
          setIsReady(true);
          opened.fitBounds(pointBounds(points.map(([lng, lat]) => ({ lng, lat }))), {
            padding: MARGIN,
            maxZoom: NEAR_ZOOM,
            linear: true,
            duration: DIVE_MS,
            animate: !isStill,
          });
        });
      })
      // The plotted dots stay in view underneath, so a failed map leaves nothing broken.
      .catch((error: unknown) => console.error("City preview map failed to load", error));
    return () => {
      isCancelled = true;
      map?.remove();
    };
  }, [center, points, barrierCount, isStill]);

  return (
    <div
      className={`absolute inset-0 transition-opacity duration-300 ${
        isReady ? "opacity-100" : "opacity-0"
      }`}
    >
      <div ref={containerRef} className="size-full" />
    </div>
  );
}
