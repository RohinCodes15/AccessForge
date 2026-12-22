"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import type { MultiLineString } from "geojson";
import type { GeoJSONSource, LineLayerSpecification, MapEventType } from "maplibre-gl";
import { useEffect, useEffectEvent, useMemo, useRef } from "react";
import {
  FIT_PADDING,
  MapOverlay,
  pointBounds,
  prefersReducedMotion,
  useMapInstance,
} from "@/components/barriers/BarrierMap";
import type { LngLat } from "@/lib/barriers";
import { MAX_FIT_ZOOM } from "@/lib/basemap";
import { nodePositions, repairPosition } from "@/lib/city-planning";
import { repairName, type Network } from "@/lib/planning-api";

/** The two points of a trip, A and B on the map; either can still be missing. */
export type Stops = { readonly start?: LngLat; readonly end?: LngLat };
/** Street geometry of each route, or null when none exists. */
export type PlanRoutes = {
  readonly before: MultiLineString | null;
  readonly after: MultiLineString | null;
};
const NO_LINE: MultiLineString = { type: "MultiLineString", coordinates: [] };

// The routes differ by width and dash as well as colour, and both show where they overlap.
const ROUTES = {
  after: { source: "af-route-after", paint: { "line-color": "#0a6b62", "line-width": 9 } },
  before: {
    source: "af-route-before",
    paint: { "line-color": "#f2c230", "line-width": 3.5, "line-dasharray": [2, 1.5] },
  },
} satisfies Record<string, { source: string; paint: LineLayerSpecification["paint"] }>;
const CHOSEN_CLASS =
  "z-10 rounded-md border-2 border-surface bg-ink px-2 py-1 text-xs font-bold whitespace-nowrap text-surface shadow-lift";
const OTHER_CLASS = "size-4 rounded-full border-[3px] border-ink bg-surface";
const STOP_CLASS =
  "z-10 flex size-8 items-center justify-center rounded-full border-2 border-ink bg-surface text-sm font-bold text-ink shadow-lift";

type Pin = {
  readonly at: LngLat;
  readonly label: string;
  readonly text: string;
  readonly className: string;
  readonly anchor?: "left" | "right";
};

function pinElement({ label, text, className }: Pin): HTMLElement {
  const element = document.createElement("div");
  element.setAttribute("role", "img");
  element.setAttribute("aria-label", label);
  element.className = className;
  element.textContent = text;
  return element;
}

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
  const { loaded, status, hasTileError } = useMapInstance(
    containerRef,
    false,
    false,
    false,
    center,
  );
  const positions = useMemo(() => nodePositions(network), [network]);

  useEffect(() => {
    if (!loaded) return;
    // Labels alternate sides, so two repairs at one crossing do not cover each other.
    const pins = network.repairs.flatMap(({ id }): Pin[] => {
      const at = repairPosition(network, positions, id);
      if (!at) return [];
      const name = repairName(network, id);
      return chosenIds.includes(id)
        ? [
            {
              at,
              label: `${name}, chosen`,
              text: `✓ ${name}`,
              className: CHOSEN_CLASS,
              anchor: chosenIds.indexOf(id) % 2 ? "left" : "right",
            },
          ]
        : [{ at, label: `${name}, not chosen`, text: "", className: OTHER_CLASS }];
    });
    const ends: readonly Pin[] = [
      ...(stops.start
        ? [{ at: stops.start, label: "Start", text: "A", className: STOP_CLASS }]
        : []),
      ...(stops.end ? [{ at: stops.end, label: "End", text: "B", className: STOP_CLASS }] : []),
    ];
    const markers = [...pins, ...ends].map((pin) =>
      new loaded.MarkerClass({ element: pinElement(pin), anchor: pin.anchor })
        .setLngLat([pin.at.lng, pin.at.lat])
        .addTo(loaded.map),
    );
    return () => markers.forEach((marker) => marker.remove());
  }, [loaded, network, positions, chosenIds, stops]);

  const pick = useEffectEvent(({ lng, lat }: LngLat) => onPick({ lng, lat }));
  useEffect(() => {
    if (!loaded) return;
    const choose = (event: { lngLat: LngLat }) => pick(event.lngLat);
    loaded.map.on("click", choose);
    return () => {
      loaded.map.off("click", choose);
    };
  }, [loaded]);

  useEffect(() => {
    if (!loaded) return;
    for (const kind of ["after", "before"] as const) {
      const { source, paint } = ROUTES[kind];
      const data = {
        type: "Feature",
        properties: {},
        geometry: routes?.[kind] ?? NO_LINE,
      } as const;
      const existing = loaded.map.getSource<GeoJSONSource>(source);
      if (existing) existing.setData(data);
      else {
        loaded.map.addSource(source, { type: "geojson", data });
        loaded.map.addLayer({ id: source, type: "line", source, paint });
      }
    }
  }, [loaded, routes]);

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
      {status === "ready" ? null : <MapOverlay status={status} canEnterCoordinates={false} />}
      {loaded ? (
        // The keyboard way to pick: move the map with the arrow keys, then press this.
        <button
          type="button"
          className="absolute bottom-3 left-3 min-h-11 rounded-md border border-accent bg-surface px-4 font-medium text-accent shadow"
          onClick={() => onPick(loaded.map.getCenter())}
        >
          Set {pickLabel} at map center
        </button>
      ) : null}
      {hasTileError ? (
        <p className="absolute top-3 right-3 left-16 max-w-[16rem] rounded-lg border border-warning bg-warning-soft px-3 py-2 text-sm text-warning shadow-card">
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
          <line x1="2" x2="34" y1="6" y2="6" strokeWidth="9" className="stroke-accent" />
        </svg>
        Route after, wide and solid
      </li>
    </ul>
  );
}
