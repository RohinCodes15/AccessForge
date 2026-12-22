"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import type { MapEventType, Marker } from "maplibre-gl";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import type { Barrier, LngLat } from "@/lib/barriers";
import { FREMONT_CENTER, MAX_FIT_ZOOM } from "@/lib/basemap";
import { fetchStreets, lockBounds, streetBounds } from "@/lib/network-api";
import { MapLocationSelection } from "./MapLocationSelection";
import { MapKey } from "./MapKey";
import { MapOverlay } from "./MapOverlay";
import { PlaceFilters } from "./PlaceFilters";
import { PlaceTag } from "./PlaceTag";
import { SkipFlightButton } from "./SkipFlightButton";
import { createMarkerElement, styleMarker } from "./barrier-marker";
import { loadLandingTiles, type LandingTile } from "./landing-tiles";
import { createMarkerArranger } from "./marker-arranger";
import { showBarrierReach } from "./map-interactions";
import {
  metersBetween,
  refreshDestinations,
  setHiddenPlaceTypes,
  trackDestinationHover,
  type DestinationHover,
} from "./map-destinations";
import { FIT_PADDING, pointBounds, prefersReducedMotion, useMapInstance } from "./use-map-instance";
import { usePlaceTypes, type PlaceTypes } from "./use-place-types";

export type MapInset = { readonly top: number; readonly left: number; readonly bottom: number };
type BarrierMapProps = {
  readonly barriers: readonly Barrier[];
  readonly selectedId: string | null;
  readonly onSelect: (id: string) => void;
  readonly onLocationSelect?: (location: LngLat) => void;
  readonly location?: LngLat | null;
  /** Size and shape of the map itself. */
  readonly className?: string;
  /** Place switches shown somewhere else on the page. Without them the map brings its own key. */
  readonly placeTypes?: PlaceTypes;
  /** Pixels covered by other parts of the page, so the camera centres on what is left. */
  readonly inset?: MapInset;
  /** Opens with a 3D camera flyover instead of framing the markers. */
  readonly isFlyover?: boolean;
  /** City to open on. Without it the map opens on Fremont and locks to the pilot streets. */
  readonly center?: LngLat;
  /** Selecting a marker leaves the map, so no selection highlight is drawn or keyed. */
  readonly isPreview?: boolean;
  /** Leaves the mouse wheel to the page, for maps inside a scroll-driven story. */
  readonly isWheelZoomOff?: boolean;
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
  className = "h-80 rounded-card sm:h-[28rem]",
  placeTypes: sharedPlaceTypes,
  inset = NO_INSET,
  isFlyover = false,
  isPreview = false,
  isWheelZoomOff = false,
  center,
}: BarrierMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const markersRef = useRef<ReadonlyMap<string, Marker>>(new Map());
  // The location picker stays top-down, so a tap lands where it looks like it lands.
  const { lng: centerLng, lat: centerLat } = center ?? FREMONT_CENTER;
  const { loaded, status, hasTileError, hasLanded, skipFlight, retry } = useMapInstance(
    containerRef,
    isFlyover,
    onLocationSelect === undefined,
    isWheelZoomOff,
    { lng: centerLng, lat: centerLat },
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
  }, [loaded, pilotStreets, hasLanded]);

  // Markers are real buttons in DOM order: reachable with Tab, operable with Enter or Space.
  useEffect(() => {
    if (!loaded) return;
    const markers = new Map(
      barriers.map((barrier, index) => {
        const element = createMarkerElement(barrier, index);
        element.addEventListener("click", () => selectBarrier(barrier.id));
        const marker = new loaded.MarkerClass({ element })
          .setLngLat([barrier.location.lng, barrier.location.lat])
          .addTo(loaded.map);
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

  // Markers that would cover each other are grouped or nudged apart. Clusters come apart while the
  // zoom is still running; the finer nudging waits until the view settles.
  useEffect(() => {
    if (!loaded) return;
    const arranger = createMarkerArranger({
      ...loaded,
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
  const showsReach = !isPreview && onLocationSelect === undefined;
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
  const ownPlaceTypes = usePlaceTypes();
  const placeTypes = sharedPlaceTypes ?? ownPlaceTypes;
  const { hiddenTypes, setPlaces } = placeTypes;
  useEffect(() => {
    if (!loaded) return;
    let landing: readonly LandingTile[] = [];
    const refresh = () => setPlaces(refreshDestinations(loaded.map, landing));
    loaded.map.on("idle", refresh);
    const stopLoading = isFlyover
      ? loadLandingTiles(loaded.map, { lng: centerLng, lat: centerLat }, (tiles) => {
          landing = tiles;
          refresh();
        })
      : undefined;
    return () => {
      loaded.map.off("idle", refresh);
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

  const map = (
    <div className={`relative isolate overflow-hidden bg-abyss ${className}`}>
      {/* Sized by height, not inset: MapLibre forces position: relative on this element. */}
      <div
        ref={containerRef}
        className={`h-full w-full transition-opacity duration-700 ${status === "ready" ? "" : "opacity-0"}`}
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
  if (sharedPlaceTypes) return map;
  return (
    <div className="space-y-4">
      {map}
      <PlaceFilters {...placeTypes} />
      <MapKey showsReach={showsReach} />
    </div>
  );
}
