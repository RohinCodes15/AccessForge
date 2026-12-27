"use client";

import type { Map as MapLibreMap, Marker } from "maplibre-gl";
import { useEffect, useState, type RefObject } from "react";
import { preload } from "react-dom";
import type { LngLat } from "@/lib/barriers";
import { FREMONT_ZOOM, basemap } from "@/lib/basemap";
import { loadMapLibre } from "@/lib/load-maplibre";
import { noteMotion } from "@/lib/webgl";
import { addCity } from "./map-city";
import { addDestinationLayers } from "./map-destinations";
import {
  FLYOVER_MAX_PITCH,
  addCityscape,
  flyoverStartView,
  isAtOverview,
  playFlyover,
  steepestAt,
} from "./map-flyover";
import { addLabelRoom } from "./label-room";
import { addInteractionLayers } from "./map-interactions";
import { paintNight } from "./map-night";

type MapStatus = "loading" | "ready" | "error";

const MAP_TITLE = "Accessibility barrier map";
export const BASEMAP = basemap(process.env.NEXT_PUBLIC_MAPTILER_KEY);
// Extra room at the bottom keeps markers clear of the controls and the attribution.
export const FIT_PADDING = { top: 64, right: 64, bottom: 112, left: 64 };

// Browsing maps open tilted so the 3D buildings read as buildings.
const BROWSE_TILT = { pitch: 50, bearing: -20 } as const;
const MAX_PIXEL_RATIO = 2;
const TILE_CACHE_ZOOM_LEVELS = 8;
/** MapLibre's "load" waits for every tile, so one stalled request would hold it back for good. */
export const MAP_LOAD_TIMEOUT_MS = 20_000;

export function prefersReducedMotion(): boolean {
  return window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
}

export function pointBounds(points: readonly LngLat[]): [[number, number], [number, number]] {
  const longitudes = points.map((point) => point.lng);
  const latitudes = points.map((point) => point.lat);
  return [
    [Math.min(...longitudes), Math.min(...latitudes)],
    [Math.max(...longitudes), Math.max(...latitudes)],
  ];
}

type LoadedMap = { readonly map: MapLibreMap; readonly MarkerClass: typeof Marker };
type MapManner = {
  readonly isFlyover: boolean;
  readonly isTilted: boolean;
  /** The wheel and one finger scroll the page past the map. Ctrl or ⌘, or two fingers, move it. */
  readonly isCooperative: boolean;
};

export function useMapInstance(
  containerRef: RefObject<HTMLDivElement | null>,
  { lng, lat }: LngLat,
  { isFlyover, isTilted, isCooperative }: MapManner,
) {
  // On its way with the page, so that it is there when MapLibre asks for it.
  preload(BASEMAP.styleUrl, { as: "fetch", crossOrigin: "anonymous" });
  const [loaded, setLoaded] = useState<LoadedMap | null>(null);
  const [status, setStatus] = useState<MapStatus>("loading");
  const [hasTileError, setHasTileError] = useState(false);
  // A flyover stopped on the way never lands: the camera then belongs to whoever stopped it.
  const [hasLanded, setHasLanded] = useState(false);
  const [skipFlight, setSkipFlight] = useState<(() => void) | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let isCancelled = false;
    let instance: MapLibreMap | null = null;
    let deadline: ReturnType<typeof setTimeout> | undefined;
    let removeCity = () => {};
    const reduceMotion = prefersReducedMotion();

    function fail(error: unknown): void {
      console.error("Barrier map failed to load", error);
      clearTimeout(deadline);
      removeCity();
      instance?.remove();
      instance = null;
      if (!isCancelled) {
        setLoaded(null);
        setStatus("error");
      }
    }

    async function initialise(container: HTMLElement): Promise<void> {
      const maplibre = await loadMapLibre();
      if (isCancelled) return;
      // A flyover opens where its camera starts, so no tiles load for a view it leaves at once.
      const view = isFlyover
        ? { ...flyoverStartView(reduceMotion), maxPitch: FLYOVER_MAX_PITCH }
        : {
            zoom: FREMONT_ZOOM,
            ...(isTilted ? BROWSE_TILT : {}),
          };
      const map = new maplibre.Map({
        container,
        style: BASEMAP.styleUrl,
        center: [lng, lat],
        ...view,
        cooperativeGestures: isCooperative,
        locale: { "Map.Title": MAP_TITLE },
        // Expanded attribution is plain inline text, so it needs no small toggle button.
        attributionControl: { compact: false },
        // 3x phone screens triple the pixels to shade for no visible gain over 2x.
        pixelRatio: Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO),
        // The edges of buildings show their steps on screens with large pixels.
        canvasContextAttributes: { antialias: window.devicePixelRatio < MAX_PIXEL_RATIO },
        transformCameraUpdate: ({ zoom, pitch }) => ({ pitch: Math.min(pitch, steepestAt(zoom)) }),
        // Hold more tiles so panning back does not re-parse buildings.
        maxTileCacheZoomLevels: TILE_CACHE_ZOOM_LEVELS,
      });
      instance = map;
      let isShown = false;
      map.addControl(new maplibre.NavigationControl({ visualizePitch: false }), "bottom-right");
      map.on("error", (event) => {
        // Before it is shown the style itself failed; afterwards only some tiles did.
        if (!isShown) fail(event.error);
        else if (!isCancelled) setHasTileError(true);
      });
      // The page's 3D scenes are built while nothing moves, so not under a flight or a drag.
      map.on("move", noteMotion);
      function fly(): void {
        if (isCancelled || !isFlyover || reduceMotion || !isAtOverview(map, { lng, lat })) return;
        const skip = playFlyover(map, { lng, lat }, (landed) => {
          setSkipFlight(null);
          setHasLanded(landed);
        });
        setSkipFlight(() => skip);
      }
      function stopWaiting(): void {
        // A background tab pauses drawing, so the map cannot finish there; wait until it is seen.
        if (document.hidden) deadline = setTimeout(stopWaiting, MAP_LOAD_TIMEOUT_MS);
        else if (isShown) {
          setHasTileError(true);
          fly();
        } else fail(new Error("The basemap style did not arrive in time."));
      }
      deadline = setTimeout(stopWaiting, MAP_LOAD_TIMEOUT_MS);
      map.once("style.load", () => {
        if (isCancelled) return;
        paintNight(map);
        addCityscape(map);
        addInteractionLayers(map);
        addDestinationLayers(map);
        addLabelRoom(map);
        removeCity = addCity(map, {
          landing: isFlyover ? { lng, lat } : null,
          isStill: reduceMotion,
        });
        // Barriers and places need the style, not the tiles or the flight, so they start here.
        isShown = true;
        setLoaded({ map, MarkerClass: maplibre.Marker });
        setStatus("ready");
        // Under reduced motion the map opened on the landing view.
        if (reduceMotion) setHasLanded(true);
      });
      // The flight waits for the overview's tiles, so it does not cross an empty map.
      map.once("load", () => {
        clearTimeout(deadline);
        fly();
      });
    }

    if (containerRef.current) initialise(containerRef.current).catch(fail);
    return () => {
      isCancelled = true;
      clearTimeout(deadline);
      removeCity();
      instance?.remove();
    };
  }, [containerRef, isFlyover, isTilted, isCooperative, lng, lat, attempt]);

  function retry(): void {
    setStatus("loading");
    setHasTileError(false);
    setAttempt((count) => count + 1);
  }
  return { loaded, status, hasTileError, hasLanded, skipFlight, retry };
}
