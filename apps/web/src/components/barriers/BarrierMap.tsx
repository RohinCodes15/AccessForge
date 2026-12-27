"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import type { MapEventType, Marker } from "maplibre-gl";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import type { Barrier, LngLat } from "@/lib/barriers";
import { FREMONT_CENTER, MAX_FIT_ZOOM } from "@/lib/basemap";
import { fetchStreets, lockBounds, streetBounds } from "@/lib/network-api";
import { useMediaQuery } from "@/lib/use-media-query";
import { MapLocationSelection } from "./MapLocationSelection";
import { MapOverlay } from "./MapOverlay";
import { PlaceTag } from "./PlaceTag";
import { SkipFlightButton } from "./SkipFlightButton";
import { createMarkerElement, styleMarker } from "./barrier-marker";
import { loadLandingTiles, type LandingTile } from "./landing-tiles";
import { createMapModels, type MapModels } from "./map-models";
import { createMarkerArranger } from "./marker-arranger";
import { showBarrierReach } from "./map-interactions";
import {
  metersBetween,
  refreshInSteps,
  setHiddenPlaceTypes,
  trackDestinationHover,
  type DestinationHover,
} from "./map-destinations";
import { FIT_PADDING, pointBounds, prefersReducedMotion, useMapInstance } from "./use-map-instance";
import type { PlaceTypes } from "./use-place-types";

export type MapInset = { readonly top: number; readonly left: number; readonly bottom: number };
type BarrierMapProps = {
  readonly barriers: readonly Barrier[];
  readonly selectedId: string | null;
  readonly onSelect: (id: string) => void;
  readonly onLocationSelect?: (location: LngLat) => void;
  readonly location?: LngLat | null;
  /** Size and shape of the map itself. */
  readonly className?: string;
  /** The place switches, which stand somewhere else on the page. */
  readonly placeTypes: PlaceTypes;
  /** Pixels covered by other parts of the page, so the camera centres on what is left. */
  readonly inset?: MapInset;
  /** Opens with a 3D camera flyover instead of framing the markers. */
  readonly isFlyover?: boolean;
  /** Stands between other parts of its page, so the page scrolls past it. */
  readonly isInPage?: boolean;
  /** City to open on. Without it the map opens on Fremont and locks to the pilot streets. */
  readonly center?: LngLat;
};

const NO_INSET: MapInset = { top: 0, left: 0, bottom: 0 };
// Selecting a barrier zooms in to street level, but never zooms out a closer view.
const SELECT_ZOOM = 16.5;
const SELECT_MS = 1100;
const INSET_MS = 500;
/** Starts at once and settles long, like a camera on a heavy arm. */
const easeCamera = (t: number): number => 1 - (1 - t) ** 4;

export function BarrierMap({
  barriers,
  selectedId,
  onSelect,
  onLocationSelect,
  location = null,
  className = "h-80",
  placeTypes: { hiddenTypes, setPlaces },
  inset = NO_INSET,
  isFlyover = false,
  isInPage = false,
  center,
}: BarrierMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const markersRef = useRef<ReadonlyMap<string, Marker>>(new Map());
  const { lng: centerLng, lat: centerLat } = center ?? FREMONT_CENTER;
  const isPicker = onLocationSelect !== undefined;
  const isTouch = useMediaQuery("(pointer: coarse)");
  const { loaded, status, hasTileError, hasLanded, skipFlight, retry } = useMapInstance(
    containerRef,
    { lng: centerLng, lat: centerLat },
    {
      isFlyover,
      // The location picker stays top-down, so a tap lands where it looks like it lands.
      isTilted: !isPicker,
      // One finger still aims the picker, for hands that cannot use two.
      isCooperative: isInPage && !(isPicker && isTouch),
    },
  );
  const isPilotMap = center === undefined;
  // Before anything moves the camera, so every later move already centres beside the panel.
  const paddedMapRef = useRef<unknown>(null);
  useEffect(() => {
    if (!loaded) return;
    const padding = { ...inset, right: 0 };
    if (paddedMapRef.current === loaded.map)
      loaded.map.easeTo({ padding, duration: INSET_MS, animate: !prefersReducedMotion() });
    else loaded.map.setPadding(padding);
    paddedMapRef.current = loaded.map;
  }, [loaded, inset]);
  const cameraPadding = useEffectEvent(() => ({ ...inset, right: 0 }));
  // The flyover owns the camera, so nothing else reframes or locks the view.
  const ownsCamera = useEffectEvent(() => isFlyover);
  const selectBarrier = useEffectEvent((id: string) => onSelect(id));
  // Markers already frame the view; otherwise frame the loaded streets.
  const hasMarkers = useEffectEvent(() => barriers.length > 0);
  // Everything shown must stay reachable inside the lock: markers and the picked location.
  const markerBounds = useEffectEvent(() => {
    const points = [
      ...barriers.map((barrier) => barrier.location),
      ...(location ? [location] : []),
    ];
    return points.length ? pointBounds(points) : null;
  });

  const [pilotStreets, setPilotStreets] = useState<ReturnType<typeof streetBounds> | null>(null);
  useEffect(() => {
    if (!loaded || !isPilotMap) return;
    const controller = new AbortController();
    // The pilot network is not drawn; its extent frames the map and bounds panning.
    fetchStreets(controller.signal).then((network) => {
      if (!network || !network.lines.length || controller.signal.aborted) return;
      const streets = streetBounds(network);
      if (ownsCamera()) {
        setPilotStreets(streets);
        return;
      }
      loaded.map.setMaxBounds(lockBounds(streets, markerBounds()));
      if (!hasMarkers()) loaded.map.fitBounds(streets, { animate: false });
    });
    return () => controller.abort();
  }, [loaded, isPilotMap]);

  // Every map, picker included, keeps panning on the pilot area. The lock moves a camera that is
  // zoomed out past it, so a flyover locks only on landing, never where someone stopped it.
  useEffect(() => {
    if (loaded && pilotStreets && hasLanded)
      loaded.map.setMaxBounds(lockBounds(pilotStreets, markerBounds()));
    // Again when the barriers change: ones that arrive after the landing must be reachable too.
  }, [loaded, pilotStreets, hasLanded, barriers]);

  // Markers are real buttons in DOM order: reachable with Tab, operable with Enter or Space.
  useEffect(() => {
    if (!loaded) return;
    const markers = new Map(
      barriers.map((barrier, index) => {
        const element = createMarkerElement(barrier, index);
        element.addEventListener("click", () => selectBarrier(barrier.id));
        // The arranger below puts it on the map while it can be seen.
        const marker = new loaded.MarkerClass({ element }).setLngLat([
          barrier.location.lng,
          barrier.location.lat,
        ]);
        return [barrier.id, marker] as const;
      }),
    );
    if (barriers.length && !ownsCamera()) {
      loaded.map.fitBounds(pointBounds(barriers.map((barrier) => barrier.location)), {
        padding: FIT_PADDING,
        maxZoom: MAX_FIT_ZOOM,
        animate: false,
      });
    }
    markersRef.current = markers;
    return () => markers.forEach((marker) => marker.remove());
  }, [loaded, barriers]);

  useEffect(() => {
    markersRef.current.forEach((marker, id) => styleMarker(marker.getElement(), id === selectedId));
  }, [loaded, barriers, selectedId]);

  // Close up, barriers stand on the map as models. The picker is about one spot, seen from above.
  const modelsRef = useRef<MapModels | null>(null);
  useEffect(() => {
    if (!loaded || isPicker) return;
    const models = createMapModels(loaded.map, barriers, markersRef.current);
    modelsRef.current = models;
    return () => {
      modelsRef.current = null;
      models.dispose();
    };
  }, [loaded, barriers, isPicker]);

  // Markers that would cover each other are grouped or nudged apart. Clusters come apart while the
  // zoom is still running; the finer nudging waits until the view settles.
  useEffect(() => {
    if (!loaded) return;
    const arranger = createMarkerArranger({
      ...loaded,
      onAlone: (ids) => modelsRef.current?.show(ids),
      markers: markersRef.current,
      locations: new Map(barriers.map((barrier) => [barrier.id, barrier.location])),
      selectedId,
      isAnimated: !prefersReducedMotion(),
    });
    arranger.settle();
    loaded.map.on("zoom", arranger.regroup);
    loaded.map.on("moveend", arranger.settle);
    return () => {
      loaded.map.off("zoom", arranger.regroup);
      loaded.map.off("moveend", arranger.settle);
      arranger.dispose();
    };
  }, [loaded, barriers, selectedId]);

  useEffect(() => {
    const selected = selectedId ? markersRef.current.get(selectedId) : undefined;
    if (!loaded || !selected) return;
    const center = selected.getLngLat();
    const showSelected = () =>
      loaded.map.easeTo({
        center,
        zoom: Math.max(loaded.map.getZoom(), SELECT_ZOOM),
        padding: cameraPadding(),
        duration: SELECT_MS,
        easing: easeCamera,
        animate: !prefersReducedMotion(),
      });
    showSelected();
    // The details panel opening beside the map narrows it, which would leave the marker off centre.
    loaded.map.on("resize", showSelected);
    // Once someone moves the map themselves, a later resize must not pull it back.
    const release = (event: MapEventType["movestart"]) => {
      if (event.originalEvent) loaded.map.off("resize", showSelected);
    };
    loaded.map.on("movestart", release);
    return () => {
      loaded.map.off("resize", showSelected);
      loaded.map.off("movestart", release);
    };
  }, [loaded, selectedId]);

  // Selecting a barrier lights up the footpaths around it; clearing the selection clears them.
  const showsReach = onLocationSelect === undefined;
  const reachCenter = barriers.find((barrier) => barrier.id === selectedId)?.location;
  const reachLng = showsReach ? reachCenter?.lng : undefined;
  const reachLat = showsReach ? reachCenter?.lat : undefined;
  useEffect(() => {
    if (!loaded) return;
    const center =
      reachLng === undefined || reachLat === undefined ? null : { lng: reachLng, lat: reachLat };
    return showBarrierReach(loaded.map, center, prefersReducedMotion());
  }, [loaded, reachLng, reachLat]);

  // Places people travel to are coloured by type and counted for the key whenever the map settles,
  // and as soon as the landing's own tiles arrive, wherever the flyover has got to by then.
  useEffect(() => {
    if (!loaded) return;
    let landing: readonly LandingTile[] = [];
    let callOff = () => {};
    const refresh = () => {
      callOff();
      callOff = refreshInSteps(loaded.map, landing, setPlaces);
    };
    loaded.map.on("idle", refresh);
    const stopLoading = isFlyover
      ? loadLandingTiles(loaded.map, { lng: centerLng, lat: centerLat }, (tiles) => {
          landing = tiles;
          refresh();
        })
      : undefined;
    return () => {
      loaded.map.off("idle", refresh);
      callOff();
      stopLoading?.();
    };
  }, [loaded, isFlyover, centerLng, centerLat, setPlaces]);

  // The place switches turn each type on and off the map.
  useEffect(() => {
    if (loaded) setHiddenPlaceTypes(loaded.map, hiddenTypes);
  }, [loaded, hiddenTypes]);

  // Pointing at a place names it and says how far the nearest reported barrier is.
  const [hover, setHover] = useState<DestinationHover | null>(null);
  useEffect(() => (loaded ? trackDestinationHover(loaded.map, setHover) : undefined), [loaded]);
  const nearestBarrierM = hover
    ? Math.min(...barriers.map((barrier) => metersBetween(hover, barrier.location)))
    : Infinity;

  return (
    <div className={`af-night relative isolate overflow-hidden ${className}`}>
      {/* Sized by height, not inset: MapLibre forces position: relative on this element. It also adds
          a class of its own here, so the class list must never change. */}
      <div
        ref={containerRef}
        data-ready={status === "ready" || undefined}
        className="h-full w-full opacity-0 transition-opacity duration-700 data-ready:opacity-100"
      />
      {status === "ready" && loaded && onLocationSelect ? (
        <MapLocationSelection
          map={loaded.map}
          MarkerClass={loaded.MarkerClass}
          location={location}
          onSelect={onLocationSelect}
        />
      ) : null}
      {status === "ready" ? null : (
        <MapOverlay status={status} canEnterCoordinates={!!onLocationSelect} onRetry={retry} />
      )}
      {loaded && skipFlight ? <SkipFlightButton map={loaded.map} onSkip={skipFlight} /> : null}
      {hover ? <PlaceTag hover={hover} nearestBarrierM={nearestBarrierM} /> : null}
      {hasTileError ? (
        <p className="absolute top-24 right-4 max-w-64 rounded-control bg-warning-soft px-4 py-3 text-small text-warning shadow-lift">
          Some map tiles failed to load. Markers and the list still work.
        </p>
      ) : null}
    </div>
  );
}
