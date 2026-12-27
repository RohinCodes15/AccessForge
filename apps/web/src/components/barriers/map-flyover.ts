import type {
  ExpressionSpecification,
  LightSpecification,
  Map as MapLibreMap,
  SkySpecification,
} from "maplibre-gl";
import { STAGE_COLORS } from "@/lib/stage-colors";
import type { LngLat } from "@/lib/barriers";

// The opening shot: from a high overview down to a tilted street-level view of the city at blue
// hour, with buildings rising out of the haze. It takes 2 s, a button skips it, and any drag,
// zoom, or selection stops it where it is (WCAG 2.2.2).
const START_VIEW = { zoom: 11.5, pitch: 0, bearing: 0 } as const;
const END_VIEW = { zoom: 15.6, pitch: 70, bearing: -28 } as const;
/** Past MapLibre's default 60° cap, so the horizon and its haze come into view. */
export const FLYOVER_MAX_PITCH = 72;
const CAMERA_MS = 2000;
/** How close, in zoom levels and degrees, counts as the same view. */
const VIEW_TOLERANCE = 1e-3;
const GRABS = ["wheel", "mousedown", "touchstart"] as const;
/** Where the wheel and one finger scroll the page past the map, only a press is meant for it. */
const COOPERATIVE_GRABS = ["mousedown"] as const;

export const BUILDINGS_LAYER = "af-buildings-3d";
export const BUILDING_SOURCE_LAYER = "building";
const BUILDINGS_MIN_ZOOM = 13;
// Buildings grow with the camera's descent: flat at the first zoom, full height by the second.
// Heights keyed on zoom are interpolated on the GPU. Animating them from JavaScript instead
// forces MapLibre to re-parse every basemap tile on every frame, which stalled loading.
const RISE_FROM_ZOOM = 13.6;
const RISE_TO_ZOOM = 15.2;
const BUILDING_OPACITY = 0.94;
/**
 * Vertical exaggeration. Fremont is mostly one and two storeys, which read as flat slabs from a
 * tilted camera; drawing them taller than mapped makes the 3D city legible. The map key says so.
 */
export const HEIGHT_SCALE = 1.7;

// Low buildings stay close to the ground colour and towers catch the last light, so
// the barrier markers and the lit paths stay the brightest things on the map.
export const BUILDING_RAMP = [
  [0, "#264845"],
  [8, "#2e5652"],
  [25, "#467772"],
  [70, "#7fa9a3"],
] as const;

// OpenStreetMap footpaths are pale lines; stairs, which stop wheelchairs, are dashed in the
// blocked tone (--color-error). Shape differs as well as colour (WCAG 1.4.1).
const WALKWAY_LAYER = "af-walkways";
const WALKWAY_GLOW_LAYER = "af-walkways-glow";
const STEPS_LAYER = "af-steps";
export const TRANSPORT_SOURCE_LAYER = "transportation";
export const WALKWAY_COLOR = "#a9c9c3";
export const STEPS_COLOR = STAGE_COLORS.error;
const NETWORK_MIN_ZOOM = 13;
export const WALKWAY_SUBCLASSES = ["footway", "pedestrian", "path"] as const;
export const isPath = (subclasses: readonly string[]): ExpressionSpecification => [
  "all",
  ["==", ["get", "class"], "path"],
  ["in", ["get", "subclass"], ["literal", subclasses]],
];
const widthByZoom = (atLow: number, atHigh: number): ExpressionSpecification => [
  "interpolate",
  ["linear"],
  ["zoom"],
  NETWORK_MIN_ZOOM,
  atLow,
  17,
  atHigh,
];
// Night haze along the horizon, only a little lighter than the streets: the landing view shows a
// sliver of sky behind the site bar, and a bright one would read as a stripe.
const SKY: SkySpecification = {
  "sky-color": STAGE_COLORS.canvas,
  "horizon-color": "#2c5557",
  "fog-color": "#1d3b39",
  "sky-horizon-blend": 0.75,
  "horizon-fog-blend": 0.55,
  "fog-ground-blend": 0.5,
};
// What is left of the sun, low in the west, so facades still shade by direction.
const SUN: LightSpecification = {
  anchor: "map",
  color: "#f6e8dc",
  // Soft enough that walls keep their colour: coloured places read the same on every side.
  intensity: 0.34,
  position: [1.3, 250, 52],
};

/** A height that rises with the camera like the buildings do, so overlays stay in step. */
export const risingHeight = (height: ExpressionSpecification): ExpressionSpecification => [
  "interpolate",
  ["linear"],
  ["zoom"],
  RISE_FROM_ZOOM,
  0,
  RISE_TO_ZOOM,
  ["*", height, HEIGHT_SCALE],
];
const heightProperty = (property: string): ExpressionSpecification =>
  risingHeight(["coalesce", ["get", property], 0]);

const buildingColor: ExpressionSpecification = [
  "interpolate",
  ["linear"],
  ["coalesce", ["get", "render_height"], 0],
  ...BUILDING_RAMP.flat(),
];

// Basemaps name their vector source differently; use whichever source draws the buildings.
export function buildingSource(map: MapLibreMap): string | null {
  for (const layer of map.getStyle()?.layers ?? []) {
    if ("source-layer" in layer && layer["source-layer"] === BUILDING_SOURCE_LAYER) {
      return typeof layer.source === "string" ? layer.source : null;
    }
  }
  return null;
}

// Basemap labels are symbol layers; buildings go beneath the first one so they never hide text.
export function firstLabelLayer(map: MapLibreMap): string | undefined {
  return map.getStyle()?.layers?.find((layer) => layer.type === "symbol")?.id;
}

/** Draws footpaths and stairs on the ground, beneath the buildings. */
function addWalkingNetwork(map: MapLibreMap, source: string): void {
  const common = {
    source,
    "source-layer": TRANSPORT_SOURCE_LAYER,
    minzoom: NETWORK_MIN_ZOOM,
    layout: { "line-cap": "round", "line-join": "round" },
  } as const;
  const walkways = isPath(WALKWAY_SUBCLASSES);
  map.addLayer(
    {
      ...common,
      id: WALKWAY_GLOW_LAYER,
      type: "line",
      filter: walkways,
      paint: {
        "line-color": WALKWAY_COLOR,
        "line-width": widthByZoom(2, 9),
        "line-blur": widthByZoom(2, 6),
        "line-opacity": 0.16,
      },
    },
    BUILDINGS_LAYER,
  );
  map.addLayer(
    {
      ...common,
      id: WALKWAY_LAYER,
      type: "line",
      filter: walkways,
      paint: {
        "line-color": WALKWAY_COLOR,
        "line-width": widthByZoom(0.6, 2.6),
        "line-opacity": 0.75,
      },
    },
    BUILDINGS_LAYER,
  );
  map.addLayer(
    {
      ...common,
      id: STEPS_LAYER,
      type: "line",
      filter: isPath(["steps"]),
      layout: { "line-join": "round" },
      paint: {
        "line-color": STEPS_COLOR,
        "line-width": widthByZoom(1.5, 4),
        "line-dasharray": [1, 0.8],
      },
    },
    BUILDINGS_LAYER,
  );
}

/** Adds extruded buildings and the walking network if the basemap has them. */
function addBuildings(map: MapLibreMap): void {
  const source = buildingSource(map);
  if (!source) return;
  map.addLayer(
    {
      id: BUILDINGS_LAYER,
      type: "fill-extrusion",
      source,
      "source-layer": BUILDING_SOURCE_LAYER,
      minzoom: BUILDINGS_MIN_ZOOM,
      paint: {
        "fill-extrusion-color": buildingColor,
        "fill-extrusion-height": heightProperty("render_height"),
        "fill-extrusion-base": heightProperty("render_min_height"),
        "fill-extrusion-opacity": BUILDING_OPACITY,
      },
    },
    firstLabelLayer(map),
  );
  addWalkingNetwork(map, source);
}

/** Where the map opens: the overview, or the final 3D view under reduced motion. */
export function flyoverStartView(reduceMotion: boolean): typeof START_VIEW | typeof END_VIEW {
  return reduceMotion ? END_VIEW : START_VIEW;
}

/**
 * Adds the sky, sunlight, and 3D buildings. Call on "style.load", before tiles are requested,
 * so the building layer is parsed with the first tiles instead of reloading them afterwards.
 */
export function addCityscape(map: MapLibreMap): void {
  map.setSky(SKY);
  map.setLight(SUN);
  addBuildings(map);
}

/** False once anyone has moved the map from the overview, so the flight never takes it back. */
export function isAtOverview(map: MapLibreMap, center: LngLat): boolean {
  const { lng, lat } = map.getCenter();
  return (
    !map.isMoving() &&
    Math.abs(map.getZoom() - START_VIEW.zoom) < VIEW_TOLERANCE &&
    Math.abs(lng - center.lng) < VIEW_TOLERANCE &&
    Math.abs(lat - center.lat) < VIEW_TOLERANCE
  );
}

/**
 * Plays the opening camera move. `onEnd` hears whether it landed or was stopped on the way, in
 * which case the camera stays there. Returns a function that skips to the landing.
 */
export function playFlyover(
  map: MapLibreMap,
  center: LngLat,
  onEnd: (hasLanded: boolean) => void,
): () => void {
  const landing = { ...END_VIEW, center: [center.lng, center.lat] as [number, number] };
  const grabs = map.cooperativeGestures.isEnabled() ? COOPERATIVE_GRABS : GRABS;
  map.flyTo({ ...landing, duration: CAMERA_MS });
  // MapLibre waits to see what a gesture is before it stops the camera; touching the map is enough.
  const grab = () => {
    map.stop();
  };
  const finish = (hasLanded: boolean) => {
    map.off("moveend", end);
    grabs.forEach((type) => map.off(type, grab));
    onEnd(hasLanded);
  };
  const end = () => finish(Math.abs(map.getZoom() - END_VIEW.zoom) < VIEW_TOLERANCE);
  map.on("moveend", end);
  grabs.forEach((type) => map.on(type, grab));
  return () => {
    map.off("moveend", end);
    map.jumpTo(landing);
    finish(true);
  };
}
