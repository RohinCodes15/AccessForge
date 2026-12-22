"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import type { MapEventType } from "maplibre-gl";
import { useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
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
import { repairName, type Network } from "@/lib/planning-api";
import {
  CHOSEN_CLASS,
  OTHER_CLASS,
  chosenPin,
  lightUpDelay,
  otherPin,
  stopPin,
  type ChosenPin,
  type PlanView,
} from "./plan-pins";
import { useRouteLayers, type PlanRoutes } from "./use-route-layers";

/** The two points of a trip, A and B on the map; either can still be missing. */
export type Stops = { readonly start?: LngLat; readonly end?: LngLat };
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
  pickLabel,
  onPick,
}: {
  readonly network: Network;
  readonly chosenIds: readonly string[];
  readonly stops: Stops;
  readonly routes: PlanRoutes | null;
  readonly center: LngLat;
  /** Names the point the next click sets, e.g. "start (A)". */
  readonly pickLabel: string;
  readonly onPick: (point: LngLat) => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  // Flat, so 3D buildings never hide a route.
  const { loaded, status, hasTileError, retry } = useMapInstance(
    containerRef,
    false,
    false,
    false,
    center,
  );
  const positions = useMemo(() => nodePositions(network), [network]);

  const [view, setView] = useState<PlanView>("after");
  const currentView = useEffectEvent(() => view);
  const curtainRef = useRef<HTMLDivElement>(null);
  const chosenPinsRef = useRef<readonly ChosenPin[]>([]);

  useEffect(() => {
    if (!loaded) return;
    const addMarker = (element: HTMLElement, at: LngLat, anchor?: "left" | "right") =>
      new loaded.MarkerClass({ element, anchor }).setLngLat([at.lng, at.lat]).addTo(loaded.map);
    const placed = network.repairs.flatMap(({ id }) => {
      const at = repairPosition(network, positions, id);
      return at ? [{ id, at, name: repairName(network, id) }] : [];
    });
    const others = placed
      .filter(({ id }) => !chosenIds.includes(id))
      .map(({ at, name }) => addMarker(otherPin(name), at));
    // Lit in the order the planner picked them, so the map tells the same story as the cost bar.
    const lit = placed
      .filter(({ id }) => chosenIds.includes(id))
      .map(({ id, at, name }) => {
        const order = chosenIds.indexOf(id);
        const pin = chosenPin(name, at, currentView(), lightUpDelay(order, chosenIds.length));
        // Labels alternate sides, so two repairs at one crossing do not cover each other.
        return { pin, marker: addMarker(pin.element, at, order % 2 ? "left" : "right") };
      });
    chosenPinsRef.current = lit.map(({ pin }) => pin);
    const markers = [
      ...others,
      ...lit.map(({ marker }) => marker),
      ...(stops.start ? [addMarker(stopPin("Start", "A"), stops.start)] : []),
      ...(stops.end ? [addMarker(stopPin("End", "B"), stops.end)] : []),
    ];
    return () => {
      chosenPinsRef.current = [];
      markers.forEach((marker) => marker.remove());
    };
  }, [loaded, network, positions, chosenIds, stops]);
  useRouteLayers(loaded?.map, routes, view, chosenPinsRef, curtainRef);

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
    const points = [...ids.flatMap((id) => repairPosition(network, positions, id) ?? []), ...trip];
    if (!points.length) return;
    framedRef.current = { map: loaded.map, stops };
    isUserViewRef.current = false;
    loaded.map.fitBounds(pointBounds(points), {
      padding: FIT_PADDING,
      maxZoom: MAX_FIT_ZOOM,
      animate: !prefersReducedMotion(),
    });
  }, [loaded, network, positions, chosenIds, stops, routes]);

  return (
    <div className="relative h-80 overflow-hidden rounded-2xl border border-line bg-canvas shadow-card sm:h-[32rem]">
      <div ref={containerRef} className="h-full w-full [&_canvas]:cursor-crosshair" />
      {status === "ready" ? null : (
        <MapOverlay status={status} canEnterCoordinates={false} onRetry={retry} />
      )}
      {/* The curtain between before and after; moved only by use-route-layers. */}
      <div
        ref={curtainRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 -left-1 z-20 w-2 border-x-2 border-ink bg-marker opacity-0 transition-opacity duration-200"
      />
      {loaded && chosenIds.length ? (
        <div
          role="group"
          aria-label="Show the map before or after repairs"
          className="absolute top-3 right-3 z-20 flex rounded-lg border-2 border-ink bg-surface p-0.5"
        >
          {VIEWS.map((item) => (
            <button
              key={item.view}
              type="button"
              aria-pressed={view === item.view}
              onClick={() => setView(item.view)}
              className="min-h-10 rounded px-3.5 font-semibold text-ink hover:bg-accent-soft aria-pressed:bg-ink aria-pressed:text-surface sm:px-5"
            >
              {item.label}
            </button>
          ))}
        </div>
      ) : null}
      {loaded ? (
        // The keyboard way to pick: move the map with the arrow keys, then press this.
        <button
          type="button"
          className="af-button-secondary absolute bottom-12 left-3 max-w-[calc(100%-1.5rem)] px-4 sm:bottom-3"
          onClick={() => onPick(loaded.map.getCenter())}
        >
          Set {pickLabel} at map center
        </button>
      ) : null}
      {hasTileError ? (
        <p className="absolute top-18 right-3 left-16 max-w-[16rem] rounded-lg border border-warning bg-warning-soft px-3 py-2 text-sm text-warning shadow-card">
          Some map tiles failed to load. The list still works.
        </p>
      ) : null}
    </div>
  );
}

/** Names each line and marker, so the map never relies on colour. */
export function PlanMapKey() {
  return (
    <ul
      aria-label="Map key"
      className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-ink"
    >
      <li className="flex items-center gap-2">
        <span aria-hidden="true" className={CHOSEN_CLASS}>
          ✓
        </span>
        Chosen repair
      </li>
      <li className="flex items-center gap-2">
        <span aria-hidden="true" className={OTHER_CLASS} />
        Other barrier
      </li>
      <li className="flex items-center gap-2">
        <svg aria-hidden="true" viewBox="0 0 36 12" className="h-3 w-9 rounded bg-ink">
          <line
            x1="2"
            x2="34"
            y1="6"
            y2="6"
            strokeWidth="3.5"
            strokeDasharray="7 5"
            className="stroke-marker"
          />
        </svg>
        Route before, thin and dashed
      </li>
      <li className="flex items-center gap-2">
        <svg aria-hidden="true" viewBox="0 0 36 12" className="h-3 w-9">
          <line x1="2" x2="34" y1="6" y2="6" strokeWidth="9" stroke="#0b8a4a" />
        </svg>
        Route after, wide and solid
      </li>
    </ul>
  );
}
