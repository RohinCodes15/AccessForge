"use client";

import { useMemo } from "react";
import { BARRIER_TYPE_LABELS, type BarrierType } from "@/lib/barriers";
import { placeStops, type Stop } from "@/lib/city-planning";
import { formatNumber, repairName, type Network } from "@/lib/planning-api";
import {
  STATUS_WORDS,
  distanceText,
  type RouteBarrier,
  type StreetRouteAnalysis,
  type StreetRouteOutcome,
} from "@/lib/routing-api";
import { TD, TH } from "./result-styles";

export type StopKey = "start" | "end";
/** Both ends of the trip; an end is missing until it is suggested or picked. */
export type PickedStops = { readonly [Key in StopKey]?: Stop };
export const STOP_LABELS: Record<StopKey, string> = { start: "start (A)", end: "end (B)" };
const STOP_KEYS = ["start", "end"] as const;

/** Picks the two points: from a list, or by choosing which one the next map click sets. */
export function StopPicker({
  network,
  stops,
  active,
  onActiveChange,
  onPick,
}: {
  readonly network: Network;
  readonly stops: PickedStops;
  readonly active: StopKey;
  readonly onActiveChange: (key: StopKey) => void;
  readonly onPick: (key: StopKey, stop: Stop) => void;
}) {
  const places = useMemo(
    () => ({
      start: placeStops(network, network.origins).map((stop) => ({
        stop,
        label: `Homes ${network.origins.findIndex((item) => item.id === stop.id) + 1} (block ${stop.id})`,
      })),
      end: placeStops(network, network.destinations).map((stop) => {
        const place = network.destinations.find((item) => item.id === stop.id);
        return { stop, label: `${place?.name ?? "Unnamed place"} (${place?.category})` };
      }),
    }),
    [network],
  );
  return (
    <div className="af-panel space-y-4 p-5">
      <fieldset>
        <legend className="font-semibold text-ink">Click the map to set your</legend>
        <div className="mt-1 flex flex-wrap gap-x-6">
          {STOP_KEYS.map((key) => (
            <label key={key} className="inline-flex min-h-11 items-center gap-2 text-ink">
              <input
                type="radio"
                name="city-route-stop"
                className="size-5 accent-accent"
                checked={active === key}
                onChange={() => onActiveChange(key)}
              />
              {STOP_LABELS[key]}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="grid gap-4 sm:grid-cols-2">
        {STOP_KEYS.map((key) => (
          <label key={key} className="af-label">
            Or choose a listed {STOP_LABELS[key]}
            <select
              className="af-select"
              value={stops[key]?.id ?? ""}
              onChange={(event) => {
                const place = places[key].find(({ stop }) => stop.id === event.target.value);
                if (place) onPick(key, place.stop);
              }}
            >
              {stops[key]?.id ? null : (
                <option value="">{stops[key] ? "Point picked on the map" : "Not set"}</option>
              )}
              {places[key].map(({ stop, label }) => (
                <option key={stop.id} value={stop.id}>
                  {label}
                </option>
              ))}
            </select>
          </label>
        ))}
      </div>
    </div>
  );
}

/** The two routes side by side; everything the map draws is also here in words. */
export function RouteComparison({
  network,
  analysis,
  error,
  onReload,
}: {
  readonly network: Network;
  /** Null until both points are set; undefined while the service works. */
  readonly analysis: StreetRouteAnalysis | null | undefined;
  readonly error?: string;
  readonly onReload: () => void;
}) {
  return (
    <section aria-labelledby="city-routes-heading" className="af-panel space-y-4 p-5">
      <h3 id="city-routes-heading" className="text-lg font-semibold text-ink">
        Wheelchair route before and after
      </h3>
      <p role="status" className="text-ink">
        {analysis
          ? comparisonText(analysis)
          : analysis === null
            ? "Set a start and an end to compare routes."
            : error
              ? ""
              : "Checking the route…"}
      </p>
      {error ? (
        <div role="alert" className="text-warning">
          <p className="font-medium">{error}</p>
          <button
            type="button"
            className="min-h-11 font-semibold text-accent underline"
            onClick={onReload}
          >
            Reload the plan and routes
          </button>
        </div>
      ) : null}
      {analysis ? <RouteTable network={network} analysis={analysis} /> : null}
      <p className="text-sm text-muted">
        Modeled from recorded barriers and not checked on site. An unrecorded barrier can block any
        route.
        {analysis
          ? ` Distances run between the nearest mapped street points: ${formatNumber(analysis.origin.snap_distance_m)} m from A and ${formatNumber(analysis.destination.snap_distance_m)} m from B.`
          : ""}
      </p>
    </section>
  );
}

function comparisonText({ current, after_repairs: after }: StreetRouteAnalysis): string {
  const change =
    current.distance_m !== null && after.distance_m !== null
      ? after.distance_m - current.distance_m
      : null;
  const difference =
    change === null
      ? ""
      : change === 0
        ? " Same distance."
        : ` ${formatNumber(Math.abs(change))} m ${change < 0 ? "shorter" : "longer"}.`;
  return `Before repairs: ${STATUS_WORDS[current.status]}. After repairs: ${STATUS_WORDS[after.status]}.${difference}`;
}

function RouteTable({
  network,
  analysis,
}: {
  readonly network: Network;
  readonly analysis: StreetRouteAnalysis;
}) {
  const repaired = new Set(
    network.repairs
      .filter((repair) => analysis.recommended_repair_ids.includes(repair.id))
      .flatMap((repair) => repair.barrier_ids),
  );
  const rows: readonly [string, (route: StreetRouteOutcome, isAfter: boolean) => string][] = [
    ["Result", (route) => STATUS_WORDS[route.status]],
    ["Distance", (route) => (route.status === "no_route" ? "No route" : distanceText(route))],
    [
      "Barriers avoided",
      (route, isAfter) =>
        barrierNames(network, route, route.barriers_avoided, (id) =>
          isAfter && repaired.has(id) ? "repaired" : "bypassed",
        ),
    ],
    [
      "Barriers still on the route",
      (route) => barrierNames(network, route, route.barriers_on_route),
    ],
  ];
  return (
    <table className="w-full border-collapse text-sm">
      <caption className="sr-only">Route before and after the chosen repairs</caption>
      <thead>
        <tr>
          <td className={TH} />
          <th scope="col" className={TH}>
            Before
          </th>
          <th scope="col" className={TH}>
            After
          </th>
        </tr>
      </thead>
      <tbody>
        {rows.map(([heading, text]) => (
          <tr key={heading}>
            <th scope="row" className={`${TD} text-left font-semibold text-ink`}>
              {heading}
            </th>
            <td className={TD}>{text(analysis.current, false)}</td>
            <td className={TD}>{text(analysis.after_repairs, true)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function barrierNames(
  network: Network,
  route: StreetRouteOutcome,
  barriers: readonly RouteBarrier[],
  how?: (barrierId: string) => string,
): string {
  if (route.status === "no_route") return "No route";
  if (!barriers.length) return "None recorded";
  const names = barriers.map((barrier) => {
    const repair = network.repairs.find((item) => item.barrier_ids.includes(barrier.id));
    const type = BARRIER_TYPE_LABELS[barrier.type as BarrierType] ?? "Steps";
    const name = repair ? `${type} (${repairName(network, repair.id)})` : type;
    return how ? `${name}, ${how(barrier.id)}` : name;
  });
  return `${barriers.length}: ${names.join("; ")}`;
}
