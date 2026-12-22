"use client";

import { Segments } from "@/components/ui/Segments";
import { BARRIER_TYPE_LABELS, type BarrierType } from "@/lib/barriers";
import { placeStops, type Stop } from "@/lib/city-planning";
import { placeCategory } from "@/lib/place-categories";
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
/** A census block id ends in the block's own number. */
const BLOCK_DIGITS = 4;

export type ListedStop = { readonly stop: Stop & { readonly id: string }; readonly label: string };

/** The homes and places on the map that a trip can use, with the words for each. */
export function listedStops(
  network: Network,
  /** Leaves out the others, for a plan whose routes were worked out for some of them only. */
  only?: { readonly origin_ids: readonly string[]; readonly destination_ids: readonly string[] },
): { readonly [Key in StopKey]: readonly ListedStop[] } {
  const homes = placeStops(network, network.origins).map((stop) => ({
    stop,
    label: `Homes ${network.origins.findIndex((item) => item.id === stop.id) + 1}, census block ${stop.id.slice(-BLOCK_DIGITS)}`,
  }));
  const places = placeStops(network, network.destinations).map((stop) => {
    const place = network.destinations.find((item) => item.id === stop.id)!;
    const kind = placeCategory(place.category).label;
    return { stop, label: place.name ? `${place.name} (${kind})` : kind };
  });
  return {
    start: homes.filter(({ stop }) => only?.origin_ids.includes(stop.id) ?? true),
    end: places.filter(({ stop }) => only?.destination_ids.includes(stop.id) ?? true),
  };
}

/** Picks the two points: from a list, or by choosing which one the next map click sets. */
export function StopPicker({
  listed,
  stops,
  active,
  onActiveChange,
  onPick,
}: {
  readonly listed: { readonly [Key in StopKey]: readonly ListedStop[] };
  readonly stops: PickedStops;
  readonly active: StopKey;
  readonly onActiveChange: (key: StopKey) => void;
  readonly onPick: (key: StopKey, stop: Stop) => void;
}) {
  return (
    <div className="space-y-5">
      <div>
        <p aria-hidden="true" className="mb-2 text-small font-semibold text-ink">
          Click the map to set your
        </p>
        <Segments
          label="Click the map to set your"
          segments={STOP_KEYS.map((key) => ({ value: key, label: STOP_LABELS[key] }))}
          value={active}
          onChange={onActiveChange}
          className="max-w-sm"
        />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        {STOP_KEYS.map((key) => (
          <label key={key} className="af-label min-w-0">
            Or choose a listed {STOP_LABELS[key]}
            <select
              className="af-select"
              value={stops[key]?.id ?? ""}
              onChange={(event) => {
                const place = listed[key].find(({ stop }) => stop.id === event.target.value);
                if (place) onPick(key, place.stop);
              }}
            >
              {stops[key]?.id ? null : (
                <option value="">{stops[key] ? "Point picked on the map" : "Not set"}</option>
              )}
              {listed[key].map(({ stop, label }) => (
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
    <div className="space-y-5">
      <p role="status" className="text-lead font-semibold text-ink">
        {analysis
          ? comparisonText(analysis)
          : analysis === null
            ? "Set a start and an end to compare routes."
            : error
              ? ""
              : "Checking the route…"}
      </p>
      {error ? (
        <div role="alert" className="af-shake rounded-card bg-warning-soft p-4 text-ink">
          <p className="font-semibold">{error}</p>
          <button type="button" className="af-link mt-1 min-h-11 cursor-pointer" onClick={onReload}>
            Reload the plan and routes
          </button>
        </div>
      ) : null}
      {analysis ? (
        <>
          <RouteBars analysis={analysis} />
          <RouteTable network={network} analysis={analysis} />
        </>
      ) : null}
      <p className="text-small text-muted">
        Modeled from recorded barriers and not checked on site. An unrecorded barrier can block any
        route.
        {analysis
          ? ` Distances run between the nearest mapped street points: ${formatNumber(analysis.origin.snap_distance_m)} m from A and ${formatNumber(analysis.destination.snap_distance_m)} m from B.`
          : ""}
      </p>
    </div>
  );
}

/** Both routes pulled straight and laid under each other, so a detour shows as length. */
function RouteBars({ analysis }: { readonly analysis: StreetRouteAnalysis }) {
  const lengths = [analysis.current.distance_m ?? 0, analysis.after_repairs.distance_m ?? 0];
  const longest = Math.max(...lengths);
  if (!longest) return null;
  return (
    <div aria-hidden="true" className="space-y-2">
      {lengths.map((length, index) => (
        <div key={index} className="flex h-4 items-center">
          <span
            key={length}
            style={{ width: `${(length / longest) * 100}%`, animationDelay: `${index * 180}ms` }}
            className={
              index
                ? "af-fill h-2 rounded-full bg-success"
                : "af-fill h-0.75 bg-[repeating-linear-gradient(90deg,var(--color-ink)_0_9px,transparent_9px_16px)]"
            }
          />
        </div>
      ))}
    </div>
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
    <table className="w-full border-collapse text-small">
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
