"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import type { GeoJSONSource, LineLayerSpecification } from "maplibre-gl";
import { useEffect, useMemo, useRef } from "react";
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

/** Node ids of the trip's two ends and of each route; a route is empty when none exists. */
export type PlanRoutes = {
  readonly start?: string;
  readonly end?: string;
  readonly before: readonly string[];
  readonly after: readonly string[];
};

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
  routes,
  center,
}: {
  readonly network: Network;
  readonly chosenIds: readonly string[];
  readonly routes: PlanRoutes | null;
  readonly center: LngLat;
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
    const stops = [
      ["Start", "A", routes?.start],
      ["End", "B", routes?.end],
    ].flatMap(([label = "", text = "", id = ""]): Pin[] => {
      const at = positions.get(id);
      return at ? [{ at, label, text, className: STOP_CLASS }] : [];
    });
    const markers = [...pins, ...stops].map((pin) =>
      new loaded.MarkerClass({ element: pinElement(pin), anchor: pin.anchor })
        .setLngLat([pin.at.lng, pin.at.lat])
        .addTo(loaded.map),
    );
    return () => markers.forEach((marker) => marker.remove());
  }, [loaded, network, positions, chosenIds, routes]);

  useEffect(() => {
    if (!loaded) return;
    for (const kind of ["after", "before"] as const) {
      const { source, paint } = ROUTES[kind];
      const line = (routes?.[kind] ?? []).flatMap((id) => {
        const at = positions.get(id);
        return at ? [[at.lng, at.lat]] : [];
      });
      const data = {
        type: "Feature",
        properties: {},
        geometry: { type: "LineString", coordinates: line },
      } as const;
      const existing = loaded.map.getSource<GeoJSONSource>(source);
      if (existing) existing.setData(data);
      else {
        loaded.map.addSource(source, { type: "geojson", data });
        loaded.map.addLayer({ id: source, type: "line", source, paint });
      }
    }
  }, [loaded, positions, routes]);

  // Frames what the plan changes; with nothing chosen, every repair.
  useEffect(() => {
    if (!loaded) return;
    const ids = chosenIds.length ? chosenIds : network.repairs.map((repair) => repair.id);
    const points = [
      ...ids.flatMap((id) => repairPosition(network, positions, id) ?? []),
      ...[
        routes?.start ?? "",
        routes?.end ?? "",
        ...(routes?.before ?? []),
        ...(routes?.after ?? []),
      ].flatMap((id) => positions.get(id) ?? []),
    ];
    if (points.length)
      loaded.map.fitBounds(pointBounds(points), {
        padding: FIT_PADDING,
        maxZoom: MAX_FIT_ZOOM,
        animate: !prefersReducedMotion(),
      });
  }, [loaded, network, positions, chosenIds, routes]);

  return (
    <div className="relative h-80 overflow-hidden rounded-2xl border border-line bg-canvas shadow-card sm:h-[32rem]">
      <div ref={containerRef} className="h-full w-full" />
      {status === "ready" ? null : <MapOverlay status={status} canEnterCoordinates={false} />}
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
