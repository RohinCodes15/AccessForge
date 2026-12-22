"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import type { MapEventType, Map as MapLibreMap, Marker } from "maplibre-gl";
import { useEffect, useEffectEvent, useRef, useState, type ReactNode, type RefObject } from "react";
import type { Barrier, LngLat } from "@/lib/barriers";
import { FREMONT_CENTER, FREMONT_ZOOM, MAX_FIT_ZOOM, basemap } from "@/lib/basemap";
import { loadMapLibre } from "@/lib/load-maplibre";
import { fetchStreets, lockBounds, streetBounds } from "@/lib/network-api";

import { MapLocationSelection } from "./MapLocationSelection";
import { Skeleton } from "@/components/ui/Skeleton";
import { MapKey } from "./MapKey";
import { SkipFlightButton } from "./SkipFlightButton";
import { loadLandingTiles, type LandingTile } from "./landing-tiles";
import { createMarkerElement, styleMarker } from "./barrier-marker";
import { createMarkerArranger } from "./marker-arranger";
import {
  FLYOVER_MAX_PITCH,
  addCityscape,
  flyoverStartView,
  isAtOverview,
  playFlyover,
} from "./map-flyover";
import { addInteractionLayers, showBarrierReach } from "./map-interactions";
import {
  addDestinationLayers,
  emptyCounts,
  metersBetween,
  refreshDestinations,
  setHiddenPlaceTypes,
  trackDestinationHover,
  type DestinationCounts,
  type DestinationHover,
} from "./map-destinations";
import { DESTINATION_TYPES, type DestinationTypeId } from "./place-types";

type MapStatus = "loading" | "ready" | "error";

type BarrierMapProps = {
  readonly barriers: readonly Barrier[];
  readonly selectedId: string | null;
  readonly onSelect: (id: string) => void;
  readonly onLocationSelect?: (location: LngLat) => void;
  readonly location?: LngLat | null;
  /** Height of the map itself; the key sits below it and never takes the map's room. */
  readonly className?: string;
  /** Overlays drawn on the map, such as the legend. */
  readonly children?: ReactNode;
  /** Opens with a 3D camera flyover instead of framing the markers. */
  readonly isFlyover?: boolean;
  /** City to open on. Without it the map opens on Fremont and locks to the pilot streets. */
  readonly center?: LngLat;
  /** Selecting a marker leaves the map, so no selection highlight is drawn or keyed. */
  readonly isPreview?: boolean;
  /** Leaves the mouse wheel to the page, for maps inside a scroll-driven story. */
  readonly isWheelZoomOff?: boolean;
};

const MAP_TITLE = "Accessibility barrier map";
const BASEMAP = basemap(process.env.NEXT_PUBLIC_MAPTILER_KEY);
// Extra room at the bottom keeps markers clear of the legend and attribution.
export const FIT_PADDING = { top: 64, right: 64, bottom: 112, left: 64 };

// Selecting a barrier zooms in to street level, but never zooms out a closer view.
const SELECT_ZOOM = 16;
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

export function useMapInstance(
  containerRef: RefObject<HTMLDivElement | null>,
  isFlyover: boolean,
  isTilted: boolean,
  isWheelZoomOff: boolean,
  { lng, lat }: LngLat,
) {
  const [loaded, setLoaded] = useState<LoadedMap | null>(null);
  const [status, setStatus] = useState<MapStatus>("loading");
  const [hasTileError, setHasTileError] = useState(false);
  // A flyover stopped on the way never lands: the camera then belongs to whoever stopped it.
  const [hasLanded, setHasLanded] = useState(false);
  const [skipFlight, setSkipFlight] = useState<(() => void) | null>(null);

  useEffect(() => {
    let isCancelled = false;
    let instance: MapLibreMap | null = null;
    let deadline: ReturnType<typeof setTimeout> | undefined;
    const reduceMotion = prefersReducedMotion();

    function fail(error: unknown): void {
      console.error("Barrier map failed to load", error);
      clearTimeout(deadline);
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
        locale: { "Map.Title": MAP_TITLE },
        // Expanded attribution is plain inline text, so it needs no small toggle button.
        attributionControl: { compact: false },
        // 3x phone screens triple the pixels to shade for no visible gain over 2x.
        pixelRatio: Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO),
        // Hold more tiles so panning back does not re-parse buildings.
        maxTileCacheZoomLevels: TILE_CACHE_ZOOM_LEVELS,
        scrollZoom: !isWheelZoomOff,
      });
      instance = map;
      let isShown = false;
      map.addControl(new maplibre.NavigationControl({ visualizePitch: false }), "top-left");
      map.on("error", (event) => {
        // Before it is shown the style itself failed; afterwards only some tiles did.
        if (!isShown) fail(event.error);
        else if (!isCancelled) setHasTileError(true);
      });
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
        addCityscape(map);
        addInteractionLayers(map);
        addDestinationLayers(map);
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
      instance?.remove();
    };
  }, [containerRef, isFlyover, isTilted, isWheelZoomOff, lng, lat]);

  return { loaded, status, hasTileError, hasLanded, skipFlight };
}

export function BarrierMap({
  barriers,
  selectedId,
  onSelect,
  onLocationSelect,
  location = null,
  className = "h-80 sm:h-[28rem]",
  children,
  isFlyover = false,
  isPreview = false,
  isWheelZoomOff = false,
  center,
}: BarrierMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const markersRef = useRef<ReadonlyMap<string, Marker>>(new Map());
  // The location picker stays top-down, so a tap lands where it looks like it lands.
  const { lng: centerLng, lat: centerLat } = center ?? FREMONT_CENTER;
  const { loaded, status, hasTileError, hasLanded, skipFlight } = useMapInstance(
    containerRef,
    isFlyover,
    onLocationSelect === undefined,
    isWheelZoomOff,
    { lng: centerLng, lat: centerLat },
  );
  const isPilotMap = center === undefined;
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
  const [places, setPlaces] = useState<DestinationCounts>(emptyCounts);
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
  }, [loaded, isFlyover, centerLng, centerLat]);

  // The key's buttons switch each place type on and off the map.
  const [hiddenTypes, setHiddenTypes] = useState<readonly DestinationTypeId[]>([]);
  useEffect(() => {
    if (loaded) setHiddenPlaceTypes(loaded.map, hiddenTypes);
  }, [loaded, hiddenTypes]);
  const toggleType = (id: DestinationTypeId) =>
    setHiddenTypes((hidden) =>
      hidden.includes(id) ? hidden.filter((item) => item !== id) : [...hidden, id],
    );
  const showOnlyType = (id: DestinationTypeId) =>
    setHiddenTypes(DESTINATION_TYPES.map((type) => type.id).filter((item) => item !== id));

  // Pointing at a place names it and says how far the nearest reported barrier is.
  const [hover, setHover] = useState<DestinationHover | null>(null);
  useEffect(() => (loaded ? trackDestinationHover(loaded.map, setHover) : undefined), [loaded]);
  const nearestBarrierM = hover
    ? Math.min(...barriers.map((barrier) => metersBetween(hover, barrier.location)))
    : Infinity;

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      {/* A size container, so overlays can rearrange when the map itself is narrow. On a wide
          map a legend sits in the bottom-left corner, and attribution keeps to the space beside it. */}
      <div
        className={`@container relative isolate overflow-hidden rounded-2xl border border-line bg-canvas shadow-card @xl:has-[.af-map-legend]:[&_.maplibregl-ctrl-bottom-right]:max-w-[calc(100%-15rem)] ${className}`}
      >
        {/* Sized by height, not inset: MapLibre forces position: relative on this element. */}
        <div ref={containerRef} className="h-full w-full" />
        {status === "ready" && loaded && onLocationSelect ? (
          <MapLocationSelection
            map={loaded.map}
            MarkerClass={loaded.MarkerClass}
            location={location}
            onSelect={onLocationSelect}
          />
        ) : null}
        {status === "ready" ? (
          children
        ) : (
          <MapOverlay status={status} canEnterCoordinates={!!onLocationSelect} />
        )}
        {loaded && skipFlight ? <SkipFlightButton map={loaded.map} onSkip={skipFlight} /> : null}
        {hover ? <PlaceTag hover={hover} nearestBarrierM={nearestBarrierM} /> : null}
        {hasTileError ? (
          <p className="absolute top-16 right-3 left-16 max-w-[16rem] rounded-lg @xl:top-3 border border-warning bg-warning-soft px-3 py-2 text-sm text-warning shadow-card">
            Some map tiles failed to load. Markers and the list still work.
          </p>
        ) : null}
      </div>
      <MapKey
        showsReach={showsReach}
        provider={BASEMAP.provider}
        places={places}
        hiddenTypes={hiddenTypes}
        onToggleType={toggleType}
        onShowOnlyType={showOnlyType}
        onShowAllTypes={() => setHiddenTypes([])}
      />
    </div>
  );
}

// Pointer-only extra detail: the key names every colour, and nothing here is needed to use the map.
// The tag sits up and to the right of the pointer, flipping sides near an edge so it is never cut.
const TAG_GAP_PX = 14;
function PlaceTag({
  hover,
  nearestBarrierM,
}: {
  readonly hover: DestinationHover;
  readonly nearestBarrierM: number;
}) {
  const shiftX = hover.isNearRight ? `calc(-100% - ${TAG_GAP_PX}px)` : `${TAG_GAP_PX}px`;
  const shiftY = hover.isNearTop ? `${TAG_GAP_PX}px` : `calc(-100% - ${TAG_GAP_PX}px)`;
  return (
    <span
      aria-hidden="true"
      className="pointer-events-none absolute z-10 flex max-w-[16rem] flex-col rounded-lg bg-ink px-3 py-2 text-xs text-surface shadow-card"
      style={{ left: hover.x, top: hover.y, transform: `translate(${shiftX}, ${shiftY})` }}
    >
      <span className="truncate text-sm font-semibold">{hover.name}</span>
      <span className="text-surface/75">
        {hover.typeLabel}
        {hover.otherCount > 0
          ? `, plus ${hover.otherCount} more ${hover.otherCount === 1 ? "place" : "places"} here`
          : null}
      </span>
      {Number.isFinite(nearestBarrierM) ? (
        <span className="mt-1 text-marker">
          Nearest reported barrier: {Math.round(nearestBarrierM)} m
        </span>
      ) : null}
    </span>
  );
}

export function MapOverlay({
  status,
  canEnterCoordinates,
}: {
  readonly status: "loading" | "error";
  readonly canEnterCoordinates: boolean;
}) {
  if (status === "loading") {
    return (
      <Skeleton label="Loading map…" className="absolute inset-0">
        {/* Grey streets, so the wait already looks like a map. */}
        <svg viewBox="0 0 400 300" preserveAspectRatio="xMidYMid slice" className="size-full">
          <path
            d="M-10 90L410 40M-10 210L410 170M90-10L130 310M270-10L300 310M-10 150L410 260"
            className="stroke-surface"
            strokeWidth="12"
          />
        </svg>
      </Skeleton>
    );
  }
  return (
    <div
      role="alert"
      className="absolute inset-0 flex items-center justify-center bg-surface p-6 text-center text-ink"
    >
      {canEnterCoordinates
        ? "The map could not be loaded. Enter coordinates using the fields instead."
        : "The map could not be loaded. Every barrier is still available in the list."}
    </div>
  );
}
