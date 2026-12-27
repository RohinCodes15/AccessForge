import type { Map as MapLibreMap, Marker } from "maplibre-gl";
import type { Barrier, LngLat } from "@/lib/barriers";
import { repairStage, type StageLook } from "@/lib/repair-stage";
import { hasGraphicsChip, whenStill } from "@/lib/webgl";
import type { MapModelLayer } from "@/components/scene/street-map-layer";

// Close up, the flat picture on a barrier's marker gives way to a small model that stands on the
// map. The marker's button stays, with its status and its source, so nothing else changes for the
// mouse, the keyboard or a screen reader.

/** Here the models begin to rise out of the ground, and here they have their size. */
export const RISE_ZOOM = 16;
export const MODEL_ZOOM = 16.45;
/** From here on they are made ready, before the reader is close enough to wait for them. */
const READY_ZOOM = 15;
const EARTH_M = 40_075_016.686;
const TILE_PX = 512;
/** How wide a model is on the screen, and how much it grows with each level closer. */
const WIDTH_PX = 84;
const GROWTH = 1.18;
/** More than ever fit side by side. */
export const MOST_MODELS = 240;

export type Standing = { readonly look: StageLook; readonly at: LngLat };

/** How wide a model is drawn, in metres: larger than life, or it would be a few pixels. */
export function modelWidthM(zoom: number, lat: number): number {
  const risen = Math.min(1, Math.max(0, (zoom - RISE_ZOOM) / (MODEL_ZOOM - RISE_ZOOM)));
  const perPixel = (EARTH_M * Math.cos((lat * Math.PI) / 180)) / (TILE_PX * 2 ** zoom);
  return risen * WIDTH_PX * GROWTH ** Math.max(0, zoom - MODEL_ZOOM) * perPixel;
}

/** The models that stand on the map: one for each barrier that is alone and has something to show. */
export function standing(
  barriers: readonly Barrier[],
  aloneIds: readonly string[],
): ReadonlyMap<string, Standing> {
  const alone = new Set(aloneIds);
  return new Map(
    barriers
      .flatMap((barrier) => {
        const stage = alone.has(barrier.id) ? repairStage(barrier) : null;
        return stage ? [[barrier.id, { look: stage.look, at: barrier.location }] as const] : [];
      })
      .slice(0, MOST_MODELS),
  );
}

export type MapModels = {
  readonly show: (aloneIds: readonly string[]) => void;
  readonly dispose: () => void;
};

const NONE: ReadonlyMap<string, Standing> = new Map();

/** Fetches the models the first time the map rests close enough, and keeps them with the markers. */
export function createMapModels(
  map: MapLibreMap,
  barriers: readonly Barrier[],
  markers: ReadonlyMap<string, Marker>,
): MapModels {
  let layer: MapModelLayer | null = null;
  let models: ReadonlyMap<string, Standing> = NONE;
  let isDisposed = false;
  let isAsked = false;
  let callOff = () => {};
  let marked: ReadonlyMap<string, Standing> = NONE;

  function markMarkers(): void {
    const next = layer !== null && map.getZoom() >= MODEL_ZOOM ? models : NONE;
    // A zoom asks in every frame, and a city has thousands of markers.
    if (next === marked) return;
    marked.forEach((_, id) => {
      if (!next.has(id)) markers.get(id)?.getElement().removeAttribute("data-model");
    });
    next.forEach((_, id) => markers.get(id)?.getElement().setAttribute("data-model", ""));
    marked = next;
  }
  function askForLayer(): void {
    if (isAsked || map.getZoom() < READY_ZOOM || !hasGraphicsChip()) return;
    isAsked = true;
    // Making them ready would hold up a zoom or a flight.
    callOff = whenStill(() => void fetchLayer());
  }
  async function fetchLayer(): Promise<void> {
    try {
      const { createMapModelLayer } = await import("@/components/scene/street-map-layer");
      if (isDisposed) return;
      const made = await createMapModelLayer(map);
      if (isDisposed) {
        made.remove();
        return;
      }
      layer = made;
      layer.stand([...models.values()]);
      markMarkers();
    } catch (error) {
      // The flat pictures say the same, so they stay.
      console.error("The barriers could not be drawn in 3D", error);
    }
  }
  function zoomed(): void {
    askForLayer();
    markMarkers();
  }
  map.on("zoom", zoomed);
  return {
    show(aloneIds) {
      models = standing(barriers, aloneIds);
      layer?.stand([...models.values()]);
      zoomed();
    },
    dispose() {
      isDisposed = true;
      callOff();
      map.off("zoom", zoomed);
      layer?.remove();
      layer = null;
      markMarkers();
    },
  };
}
