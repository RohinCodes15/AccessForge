import type { MultiLineString } from "geojson";
import type { GeoJSONSource, LineLayerSpecification, Map as MapLibreMap } from "maplibre-gl";
import { useCallback, useEffect, useRef, type RefObject } from "react";
import { prefersReducedMotion } from "@/components/barriers/use-map-instance";
import { STAGE_COLORS } from "@/lib/stage-colors";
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
const AFTER_PAINT = { "line-color": STAGE_COLORS.route, "line-width": 7 } as const;
const GLOW_PAINT = {
  "line-color": STAGE_COLORS.route,
  "line-width": 26,
  "line-blur": 18,
  "line-opacity": 0.55,
} as const;
// A dark edge under each line, because it also crosses pale footpaths and tall buildings.
const AFTER_CASING = { "line-color": STAGE_COLORS.well, "line-width": 11 } as const;
// The routes differ by width and dash as well as colour, and both show where they overlap.
// `moving` stands in for the after route while it is being drawn or uncovered.
const LAYERS = {
  after: { id: "af-route-after", paint: AFTER_PAINT, casing: AFTER_CASING, isLit: true },
  moving: { id: "af-route-moving", paint: AFTER_PAINT, casing: AFTER_CASING, isLit: true },
  before: {
    id: "af-route-before",
    paint: { "line-color": STAGE_COLORS.ink, "line-width": 3, "line-dasharray": [2, 1.6] },
    // Dashes are measured in line widths: these are as long as the ones above, so the after route
    // still shows between them.
    casing: { "line-color": STAGE_COLORS.well, "line-width": 5, "line-dasharray": [1.2, 0.96] },
    isLit: false,
  },
} satisfies Record<
  string,
  {
    id: string;
    paint: LineLayerSpecification["paint"];
    casing: LineLayerSpecification["paint"];
    isLit: boolean;
  }
>;
type LayerName = keyof typeof LAYERS;
const glowId = (id: string) => `${id}-glow`;
const casingId = (id: string) => `${id}-casing`;

// Gentle, so the map's own drawing (a frame behind) keeps up with the curtain.
const easeInOut = (t: number) => (1 - Math.cos(Math.PI * t)) / 2;

function setLine(map: MapLibreMap, name: LayerName, geometry: MultiLineString): void {
  const { id, paint, casing, isLit } = LAYERS[name];
  const data = { type: "Feature", properties: {}, geometry } as const;
  const existing = map.getSource<GeoJSONSource>(id);
  if (existing) {
    existing.setData(data);
    return;
  }
  map.addSource(id, { type: "geojson", data });
  const line = {
    type: "line",
    source: id,
    layout: { "line-cap": isLit ? "round" : "butt", "line-join": "round" },
  } as const;
  if (isLit) map.addLayer({ ...line, id: glowId(id), paint: GLOW_PAINT });
  map.addLayer({ ...line, id: casingId(id), paint: casing });
  map.addLayer({ ...line, id, paint });
}

function setShown(map: MapLibreMap, name: LayerName, isShown: boolean): void {
  const { id, isLit } = LAYERS[name];
  const visibility = isShown ? "visible" : "none";
  if (isLit) map.setLayoutProperty(glowId(id), "visibility", visibility);
  map.setLayoutProperty(casingId(id), "visibility", visibility);
  map.setLayoutProperty(id, "visibility", visibility);
}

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

const shareOf = (view: PlanView) => (view === "after" ? 1 : 0);

/**
 * Draws the plan's routes. A new route is drawn from its start to its end; switching between
 * before and after pulls a curtain across the map that uncovers or covers the repaired route.
 * The curtain can also be pulled by hand: `pull` puts it somewhere, `release` says which side it
 * falls to and takes it there.
 */
export function useRouteLayers(
  map: MapLibreMap | undefined,
  routes: PlanRoutes | null,
  view: PlanView,
  pins: RefObject<readonly ChosenPin[]>,
  stageRef: RefObject<HTMLElement | null>,
): { readonly pull: (share: number) => void; readonly release: () => PlanView } {
  const drawnRef = useRef<{ routes: PlanRoutes | null; view: PlanView } | null>(null);
  const shareRef = useRef(1);
  const stopRef = useRef(() => {});
  const after = routes?.after ?? NO_LINE;

  const moveCurtain = useCallback(
    (share: number, isSweeping: boolean) => {
      shareRef.current = share;
      stageRef.current?.style.setProperty("--share", String(share));
      stageRef.current?.toggleAttribute("data-sweeping", isSweeping);
    },
    [stageRef],
  );
  const settle = useCallback(
    (target: PlanView) => {
      if (!map) return;
      setShown(map, "after", target === "after");
      setShown(map, "moving", false);
      pins.current.forEach((pin) => pin.show(target));
      moveCurtain(shareOf(target), false);
    },
    [map, pins, moveCurtain],
  );
  /** Everything left of the curtain is repaired, everything right of it is not. */
  const uncover = useCallback(
    (share: number) => {
      if (!map) return;
      moveCurtain(share, true);
      const limit = (stageRef.current?.clientWidth ?? 0) * share;
      const screenX = (lng: number, lat: number) => map.project([lng, lat]).x;
      setLine(
        map,
        "moving",
        leftOf(after, limit, ([lng, lat]) => screenX(lng!, lat!)),
      );
      setShown(map, "after", false);
      setShown(map, "moving", true);
      pins.current.forEach((pin) =>
        pin.show(screenX(pin.at.lng, pin.at.lat) <= limit ? "after" : "before"),
      );
    },
    [map, after, pins, stageRef, moveCurtain],
  );
  const glideTo = useCallback(
    (target: PlanView) => {
      stopRef.current();
      if (prefersReducedMotion()) {
        settle(target);
        return;
      }
      const from = shareRef.current;
      const way = shareOf(target) - from;
      stopRef.current = play(
        Math.max(Math.abs(way) * SWEEP_MS, 1),
        (share) => uncover(from + way * share),
        () => settle(target),
      );
    },
    [settle, uncover],
  );

  useEffect(() => {
    if (!map) return;
    const drawn = drawnRef.current;
    const isNewRoute = drawn?.routes !== routes;
    const isNewView = drawn !== null && drawn.view !== view;
    drawnRef.current = { routes, view };
    if (isNewRoute || !map.getSource(LAYERS.after.id)) {
      setLine(map, "after", after);
      setLine(map, "moving", NO_LINE);
      setLine(map, "before", routes?.before ?? NO_LINE);
    }
    const draws = isNewRoute && view === "after" && after.coordinates.length > 0;
    if (isNewView) glideTo(view);
    else if (draws && !prefersReducedMotion()) {
      settle(view);
      setShown(map, "after", false);
      setShown(map, "moving", true);
      stopRef.current = play(
        DRAW_MS,
        (share) => setLine(map, "moving", drawnTo(after, share)),
        () => settle(view),
      );
    } else settle(view);
    return () => stopRef.current();
  }, [map, routes, after, view, settle, glideTo]);

  const pull = useCallback(
    (share: number) => {
      stopRef.current();
      uncover(Math.min(1, Math.max(0, share)));
    },
    [uncover],
  );
  const release = useCallback(() => {
    const target: PlanView = shareRef.current >= 0.5 ? "after" : "before";
    // Falling back to the side it came from changes no state, so nothing else would move it.
    glideTo(target);
    return target;
  }, [glideTo]);
  return { pull, release };
}
