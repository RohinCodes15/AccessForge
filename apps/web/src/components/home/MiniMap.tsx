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

const BASEMAP = basemap(process.env.NEXT_PUBLIC_MAPTILER_KEY);
const FAR_ZOOM = 11;
const NEAR_ZOOM = 15;
/** Pixels kept clear of marks: the credit runs along the top. */
const MARGIN = { top: 48, right: 24, bottom: 20 } as const;
const DIVE_MS = 1600;
/** --color-blocked, --color-place-transit and --color-abyss; map paint cannot read CSS variables. */
const MARK_COLORS = { barrier: "#ff8b78", place: "#d3e4e9", edge: "#03121a" } as const;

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
              "circle-color": barrierCount ? MARK_COLORS.barrier : MARK_COLORS.place,
              "circle-stroke-color": MARK_COLORS.edge,
              "circle-stroke-width": 1.5,
            },
          });
          setIsReady(true);
          // The card's words stand on the left, so the marks gather in the right half.
          opened.fitBounds(pointBounds(points.map(([lng, lat]) => ({ lng, lat }))), {
            padding: { ...MARGIN, left: opened.getContainer().clientWidth / 2 },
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
