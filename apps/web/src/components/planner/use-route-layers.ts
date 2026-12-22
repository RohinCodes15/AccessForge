import type { MultiLineString } from "geojson";
import type { GeoJSONSource, LineLayerSpecification, Map as MapLibreMap } from "maplibre-gl";
import { useEffect, useRef, type RefObject } from "react";
import { prefersReducedMotion } from "@/components/barriers/use-map-instance";
import type { ChosenPin, PlanView } from "./plan-pins";
import { drawnTo, leftOf } from "./route-drawing";

/** Street geometry of each route, or null when none exists. */
export type PlanRoutes = {
  readonly before: MultiLineString | null;
  readonly after: MultiLineString | null;
};

const NO_LINE: MultiLineString = { type: "MultiLineString", coordinates: [] };
const DRAW_MS = 1100;
const SWEEP_MS = 1000;
const AFTER_PAINT = { "line-color": "#0b8a4a", "line-width": 9 } as const;
// The routes differ by width and dash as well as colour, and both show where they overlap.
// `moving` stands in for the after route while it is being drawn or uncovered.
const LAYERS = {
  after: { id: "af-route-after", paint: AFTER_PAINT },
  moving: { id: "af-route-moving", paint: AFTER_PAINT },
  before: {
    id: "af-route-before",
    paint: { "line-color": "#f2c230", "line-width": 3.5, "line-dasharray": [2, 1.5] },
  },
} satisfies Record<string, { id: string; paint: LineLayerSpecification["paint"] }>;
type LayerName = keyof typeof LAYERS;

// Gentle, so the map's own drawing (a frame behind) keeps up with the curtain.
const easeInOut = (t: number) => (1 - Math.cos(Math.PI * t)) / 2;

function setLine(map: MapLibreMap, name: LayerName, geometry: MultiLineString): void {
  const { id, paint } = LAYERS[name];
  const data = { type: "Feature", properties: {}, geometry } as const;
  const existing = map.getSource<GeoJSONSource>(id);
  if (existing) {
    existing.setData(data);
    return;
  }
  map.addSource(id, { type: "geojson", data });
  map.addLayer({
    id,
    type: "line",
    source: id,
    layout: { "line-cap": name === "before" ? "butt" : "round", "line-join": "round" },
    paint,
  });
}

const setShown = (map: MapLibreMap, name: LayerName, isShown: boolean) =>
  map.setLayoutProperty(LAYERS[name].id, "visibility", isShown ? "visible" : "none");

/** Calls `frame` with 0 to 1 over `duration`, then `end`. Returns a way to stop early. */
function play(duration: number, frame: (share: number) => void, end: () => void): () => void {
  let start: number | null = null;
  let id = requestAnimationFrame(function step(now) {
    start ??= now;
    const share = Math.min(1, (now - start) / duration);
    frame(easeInOut(share));
    if (share < 1) id = requestAnimationFrame(step);
    else end();
  });
  return () => cancelAnimationFrame(id);
}

/**
 * Draws the plan's routes. A new route is drawn from its start to its end; switching between
 * before and after pulls a curtain across the map that uncovers or covers the repaired route.
 */
export function useRouteLayers(
  map: MapLibreMap | undefined,
  routes: PlanRoutes | null,
  view: PlanView,
  pins: RefObject<readonly ChosenPin[]>,
  curtainRef: RefObject<HTMLDivElement | null>,
): void {
  const drawnRef = useRef<{ routes: PlanRoutes | null; view: PlanView } | null>(null);

  useEffect(() => {
    if (!map) return;
    const drawn = drawnRef.current;
    const isNewRoute = drawn?.routes !== routes;
    const isNewView = drawn !== null && drawn.view !== view;
    drawnRef.current = { routes, view };
    const after = routes?.after ?? NO_LINE;
    if (isNewRoute || !map.getSource(LAYERS.after.id)) {
      setLine(map, "after", after);
      setLine(map, "moving", NO_LINE);
      setLine(map, "before", routes?.before ?? NO_LINE);
    }
    const settle = () => {
      setShown(map, "after", view === "after");
      setShown(map, "moving", false);
      pins.current.forEach((pin) => pin.show(view));
      if (curtainRef.current) curtainRef.current.style.opacity = "0";
    };
    const hasMotion = !prefersReducedMotion() && after.coordinates.length > 0;
    if (!hasMotion || (!isNewView && !(isNewRoute && view === "after"))) {
      settle();
      return;
    }
    setShown(map, "after", false);
    setLine(map, "moving", NO_LINE);
    setShown(map, "moving", true);
    const stop = isNewView
      ? play(
          SWEEP_MS,
          (share) => sweep(map, after, view === "after" ? share : 1 - share, pins, curtainRef),
          settle,
        )
      : play(DRAW_MS, (share) => setLine(map, "moving", drawnTo(after, share)), settle);
    return () => {
      stop();
      settle();
    };
  }, [map, routes, view, pins, curtainRef]);
}

/** One frame of the curtain: everything left of it is repaired, everything right is not. */
function sweep(
  map: MapLibreMap,
  after: MultiLineString,
  share: number,
  pins: RefObject<readonly ChosenPin[]>,
  curtainRef: RefObject<HTMLDivElement | null>,
): void {
  const curtain = curtainRef.current;
  const limit = (curtain?.parentElement?.clientWidth ?? 0) * share;
  if (curtain) {
    curtain.style.opacity = "1";
    curtain.style.transform = `translateX(${limit}px)`;
  }
  const screenX = (lng: number, lat: number) => map.project([lng, lat]).x;
  setLine(
    map,
    "moving",
    leftOf(after, limit, ([lng, lat]) => screenX(lng!, lat!)),
  );
  pins.current.forEach((pin) =>
    pin.show(screenX(pin.at.lng, pin.at.lat) <= limit ? "after" : "before"),
  );
}
