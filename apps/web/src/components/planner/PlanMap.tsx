"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import { ChevronsLeftRight } from "lucide-react";
import type { MapEventType } from "maplibre-gl";
import {
  useEffect,
  useEffectEvent,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent,
  type ReactNode,
} from "react";
import { MapOverlay } from "@/components/barriers/MapOverlay";
import {
  FIT_PADDING,
  pointBounds,
  prefersReducedMotion,
  useMapInstance,
} from "@/components/barriers/use-map-instance";
import type { LngLat } from "@/lib/barriers";
import { MAX_FIT_ZOOM } from "@/lib/basemap";
import { nodePositions, repairPosition } from "@/lib/city-planning";
import { placesReconnected } from "@/lib/places-reconnected";
import { repairName, type Network } from "@/lib/planning-api";
import {
  chosenPin,
  lightUpDelay,
  otherPin,
  placePin,
  stopPin,
  type ChosenPin,
  type PlanView,
} from "./plan-pins";
import { useMarkers, type Pin } from "./use-markers";
import { useRouteLayers, type PlanRoutes } from "./use-route-layers";

/** The two points of a trip, A and B on the map; either can still be missing. */
export type Stops = { readonly start?: LngLat; readonly end?: LngLat };
/** The places come on once the first repairs are lit: cause, then effect. */
const PLACES_AFTER_MS = 450;
/** Lamps stand above their corner; A and B hang below theirs, clear of the button. */
const PIN_ROOM = { top: 104, bottom: 136 };
/** About 40 m: repairs on two corners of one crossing. */
const CROWDED_DEGREES = 0.0004;
/** Which way a lamp leans so that it does not hide another at the same crossing: -1, 0 or 1. */
function leanFrom(at: LngLat, others: readonly LngLat[]): number {
  const neighbor = others.find(
    (other) =>
      (other.lng !== at.lng || other.lat !== at.lat) &&
      Math.hypot(other.lng - at.lng, other.lat - at.lat) < CROWDED_DEGREES,
  );
  if (!neighbor) return 0;
  return Math.sign(at.lng - neighbor.lng) || Math.sign(at.lat - neighbor.lat);
}

const VIEWS = [
  { view: "before", label: "Before" },
  { view: "after", label: "After" },
] as const satisfies readonly { view: PlanView; label: string }[];

export function PlanMap({
  network,
  chosenIds,
  stops,
  routes,
  center,
  isFramedOnTrip = false,
  pickLabel,
  onPick,
  children,
}: {
  readonly network: Network;
  readonly chosenIds: readonly string[];
  readonly stops: Stops;
  readonly routes: PlanRoutes | null;
  readonly center: LngLat;
  /** Opens on the trip alone instead of the trip and the repairs. */
  readonly isFramedOnTrip?: boolean;
  /** Names the point the next click sets, e.g. "start (A)". */
  readonly pickLabel: string;
  readonly onPick: (point: LngLat) => void;
  /** Laid over the map. */
  readonly children?: ReactNode;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  // Flat, so 3D buildings never hide a route.
  const { loaded, status, hasTileError, retry } = useMapInstance(containerRef, center, {
    isFlyover: false,
    isTilted: false,
    isCooperative: true,
  });
  const positions = useMemo(() => nodePositions(network), [network]);

  const [view, setView] = useState<PlanView>("after");
  // What a lamp shows when it appears: with the map on "before", its barrier.
  const currentViewRef = useRef(view);
  useEffect(() => {
    currentViewRef.current = view;
  }, [view]);
  const stageRef = useRef<HTMLDivElement>(null);
  const chosenPinsRef = useRef<readonly ChosenPin[]>([]);

  const pins = useMemo<readonly Pin[]>(() => {
    const chosenAt = chosenIds.flatMap((id) => repairPosition(network, positions, id) ?? []);
    const repairs = network.repairs.flatMap(({ id }): readonly Pin[] => {
      const at = repairPosition(network, positions, id);
      if (!at) return [];
      const name = repairName(network, id);
      if (!chosenIds.includes(id))
        return [{ key: `${id} unlit`, at, create: () => otherPin(name) }];
      return [
        {
          key: `${id} lit`,
          at,
          anchor: "bottom",
          create: (turn, count) => {
            const pin = chosenPin(name, at, currentViewRef.current, lightUpDelay(turn, count));
            pin.element.style.setProperty("--lean", String(leanFrom(at, chosenAt)));
            chosenPinsRef.current = [
              ...chosenPinsRef.current.filter(({ element }) => element.isConnected),
              pin,
            ];
            return pin.element;
          },
        },
      ];
    });
    const reached = new Set(placesReconnected(network, chosenIds));
    const places = network.destinations.flatMap((place): readonly Pin[] => {
      const at = positions.get(place.node_id);
      if (!at || !reached.has(place.id)) return [];
      return [
        {
          key: place.id,
          at,
          create: (turn, count) => placePin(place, PLACES_AFTER_MS + lightUpDelay(turn, count)),
        },
      ];
    });
    const ends = [
      { at: stops.start, label: "Start", letter: "A" },
      { at: stops.end, label: "End", letter: "B" },
    ].flatMap(({ at, label, letter }): readonly Pin[] =>
      at
        ? [
            {
              key: `${letter} ${at.lng} ${at.lat}`,
              at,
              // Repairs stand on their corner, so the ends of a trip hang below theirs.
              anchor: "top",
              create: () => stopPin(label, letter),
            },
          ]
        : [],
    );
    return [...repairs, ...places, ...ends];
  }, [network, positions, chosenIds, stops]);
  useMarkers(loaded, pins);
  const curtain = useRouteLayers(loaded?.map, routes, view, chosenPinsRef, stageRef);

  function pullCurtain(event: PointerEvent<HTMLElement>) {
    const stage = stageRef.current?.getBoundingClientRect();
    if (!stage || !event.currentTarget.hasPointerCapture(event.pointerId)) return;
    curtain.pull((event.clientX - stage.left) / stage.width);
  }

  const pick = useEffectEvent(({ lng, lat }: LngLat) => onPick({ lng, lat }));
  useEffect(() => {
    if (!loaded) return;
    const choose = (event: { lngLat: LngLat }) => pick(event.lngLat);
    loaded.map.on("click", choose);
    return () => {
      loaded.map.off("click", choose);
    };
  }, [loaded]);

  // Opens on the trip and what the plan changes; with nothing chosen, on every repair. After that
  // the camera moves only when part of the trip is out of view, so a click never shifts the map.
  const framedRef = useRef<{ readonly map: unknown; readonly stops: Stops } | null>(null);
  // Set once someone moves the map after that; a route that arrives late must not pull it back.
  const isUserViewRef = useRef(false);
  useEffect(() => {
    if (!loaded) return;
    const keepView = (event: MapEventType["movestart"]) => {
      if (event.originalEvent) isUserViewRef.current = true;
    };
    loaded.map.on("movestart", keepView);
    return () => {
      loaded.map.off("movestart", keepView);
    };
  }, [loaded]);
  useEffect(() => {
    if (!loaded) return;
    const framed = framedRef.current?.map === loaded.map ? framedRef.current : null;
    if (framed && isUserViewRef.current && framed.stops === stops) return;
    const trip = [
      ...(stops.start ? [stops.start] : []),
      ...(stops.end ? [stops.end] : []),
      ...[routes?.before, routes?.after].flatMap((line) =>
        (line?.coordinates ?? []).flat().map(([lng, lat]) => ({ lng, lat })),
      ),
    ];
    const view = framed ? loaded.map.getBounds() : null;
    if (view && trip.every((point) => view.contains(point))) return;
    const ids = chosenIds.length ? chosenIds : network.repairs.map((repair) => repair.id);
    const repairs = isFramedOnTrip && trip.length ? [] : ids;
    const points = [
      ...repairs.flatMap((id) => repairPosition(network, positions, id) ?? []),
      ...trip,
    ];
    if (!points.length) return;
    framedRef.current = { map: loaded.map, stops };
    isUserViewRef.current = false;
    loaded.map.fitBounds(pointBounds(points), {
      padding: { ...FIT_PADDING, ...PIN_ROOM },
      maxZoom: MAX_FIT_ZOOM,
      animate: !prefersReducedMotion(),
    });
  }, [loaded, network, positions, chosenIds, stops, routes, isFramedOnTrip]);

  return (
    <div
      ref={stageRef}
      className="@container relative h-[46svh] min-h-80 overflow-hidden bg-abyss lg:h-auto lg:min-h-[33rem]"
    >
      <div ref={containerRef} className="absolute! inset-0 [&_canvas]:cursor-crosshair" />
      {status === "ready" ? null : (
        <MapOverlay status={status} canEnterCoordinates={false} onRetry={retry} />
      )}
      {/* Moved only by use-route-layers. */}
      <div aria-hidden="true" className="af-curtain" />
      {loaded && chosenIds.length ? (
        <>
          {/* Pulling the curtain by hand; the two buttons do the same from the keyboard. */}
          <div
            aria-hidden="true"
            title="Drag to compare before and after"
            className="af-curtain-grip grid size-11 place-items-center rounded-full bg-lamp text-on-lamp shadow-lift"
            onPointerDown={(event) => event.currentTarget.setPointerCapture(event.pointerId)}
            onPointerMove={pullCurtain}
            onLostPointerCapture={() => setView(curtain.release())}
          >
            <ChevronsLeftRight className="size-6" />
          </div>
          <div
            role="group"
            aria-label="Show the map before or after repairs"
            className="af-segments absolute top-3 right-3 z-20 shadow-lift"
          >
            <span
              aria-hidden="true"
              className="af-segment-thumb"
              style={
                {
                  "--segments": VIEWS.length,
                  "--selected": VIEWS.findIndex((item) => item.view === view),
                } as CSSProperties
              }
            />
            {VIEWS.map((item) => (
              <button
                key={item.view}
                type="button"
                aria-pressed={view === item.view}
                onClick={() => setView(item.view)}
                className="af-segment"
              >
                {item.label}
              </button>
            ))}
          </div>
        </>
      ) : null}
      {loaded ? (
        // The keyboard way to pick: move the map with the arrow keys, then press this.
        <button
          type="button"
          className="af-button-secondary absolute bottom-10 left-3 z-10 max-w-[calc(100%-1.5rem)] bg-surface/90 px-4 text-caption sm:bottom-3 sm:text-small"
          onClick={() => onPick(loaded.map.getCenter())}
        >
          Set {pickLabel} at map center
        </button>
      ) : null}
      {children}
      {hasTileError ? (
        <p className="absolute top-18 right-3 left-16 max-w-64 rounded-card bg-warning-soft px-3 py-2 text-small text-warning">
          Some map tiles failed to load. The list still works.
        </p>
      ) : null}
    </div>
  );
}

/** Names each line and marker, so the map never relies on colour. */
export function PlanMapKey({ className = "" }: { readonly className?: string }) {
  return (
    <ul
      aria-label="Map key"
      className={`flex flex-wrap items-center gap-x-6 gap-y-2.5 text-small text-muted ${className}`}
    >
      <li className="flex items-center gap-2.5">
        {/* The number and stem belong to the map; the key shows only the lamp. */}
        <span
          aria-hidden="true"
          className="grid size-5 place-items-center rounded-full bg-lamp text-caption font-extrabold text-on-lamp shadow-[0_0_14px_3px_rgb(255_185_59/0.45)]"
        >
          ✓
        </span>
        Chosen repair
      </li>
      <li className="flex items-center gap-2.5">
        <span aria-hidden="true" className="af-repair-unlit" />
        Other barrier
      </li>
      <li className="flex items-center gap-2.5">
        <svg aria-hidden="true" viewBox="0 0 36 12" className="h-3 w-9">
          <path
            d="M1 6H35"
            className="stroke-ink"
            strokeWidth="3"
            strokeDasharray="6 5"
            fill="none"
          />
        </svg>
        Route before, thin and dashed
      </li>
      <li className="flex items-center gap-2.5">
        <svg aria-hidden="true" viewBox="0 0 36 12" className="h-3 w-9">
          <path
            d="M4 6H32"
            className="stroke-success"
            strokeWidth="7"
            strokeLinecap="round"
            fill="none"
          />
        </svg>
        Route after, wide and solid
      </li>
    </ul>
  );
}
