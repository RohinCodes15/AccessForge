"use client";

import { useState } from "react";
import { BARRIER_TYPE_LABELS, type BarrierType } from "@/lib/barriers";
import { formatNumber, repairName, type Network } from "@/lib/planning-api";
import type { RouteAnalysis } from "@/lib/routing-api";
import styles from "./route-scene.module.css";

function scenePath(ids: readonly string[], network: Network): string | null {
  const nodes = new Map(network.nodes.map((node) => [node.id, node]));
  const points = ids.map((id) => nodes.get(id));
  if (points.length < 2 || points.some((node) => !node)) return null;
  const projected = points.map(
    (node) => [node!.x_m - node!.y_m * 0.45, -node!.y_m * 0.55 - node!.x_m * 0.18] as const,
  );
  const xs = projected.map(([x]) => x);
  const ys = projected.map(([, y]) => y);
  const left = Math.min(...xs);
  const top = Math.min(...ys);
  const scale = Math.min(
    260 / Math.max(1, Math.max(...xs) - left),
    90 / Math.max(1, Math.max(...ys) - top),
  );
  return projected
    .map(
      ([x, y], index) =>
        `${index === 0 ? "M" : "L"} ${24 + (x - left) * scale} ${25 + (y - top) * scale}`,
    )
    .join(" ");
}

export function RouteScene({
  analysis,
  network,
}: {
  readonly analysis: RouteAnalysis;
  readonly network: Network;
}) {
  const [after, setAfter] = useState(true);
  const [replay, setReplay] = useState(0);
  const route = after ? analysis.after_repairs : analysis.current;
  const blockers =
    analysis.current.reason === "barrier"
      ? analysis.affecting_barriers.filter((item) => item.blocks_profile)
      : [];
  const repairs = network.repairs.filter((repair) =>
    analysis.recommended_repair_ids.includes(repair.id),
  );
  const pairs = blockers.flatMap((barrier) => {
    const repair = repairs.find(({ barrier_ids }) => barrier_ids.includes(barrier.id));
    return repair ? [{ barrier, repair }] : [];
  });
  const path = route.status === "no_route" ? null : scenePath(route.node_ids, network);
  const edges = new Map(network.edges.map((edge) => [edge.id, edge]));
  const hotspots = new Map(
    [...route.barriers_on_route, ...(after ? pairs.map(({ barrier }) => barrier) : blockers)].map(
      (barrier) => [barrier.id, barrier],
    ),
  );
  const label = (type: string) =>
    BARRIER_TYPE_LABELS[type as BarrierType] ?? (type === "steps" ? "Steps" : type);

  return (
    <section aria-label="Route visualization" className="mt-6 space-y-4">
      <div role="group" aria-label="Route state" className="flex flex-wrap gap-2">
        <button
          type="button"
          className="af-button-secondary min-h-11"
          aria-pressed={!after}
          onClick={() => setAfter(false)}
        >
          Before repairs
        </button>
        <button
          type="button"
          className="af-button-secondary min-h-11"
          aria-pressed={after}
          onClick={() => setAfter(true)}
        >
          After repairs
        </button>
      </div>
      <div key={`${after}-${replay}`}>
        {after && pairs.length > 0 && (
          <div
            className={`${styles.cutaway} flex items-center gap-4 rounded-card border border-line p-3`}
          >
            <svg aria-hidden="true" width="85" height="48" viewBox="0 0 85 48" fill="none">
              <path
                d="M3 28 28 14 48 25 22 40Z M48 25 65 14 82 22 63 36Z"
                fill="currentColor"
                opacity=".25"
              />
              <path
                d="m8 25 15-9 15 7v9l-15 9-15-8Z"
                className="text-blocked"
                fill="currentColor"
              />
              <path d="m50 26 15-9 14 6-15 9Z" className="text-success" fill="currentColor" />
            </svg>
            <p>Blocking barrier and recommended repair</p>
          </div>
        )}
        {path && (
          <svg
            aria-hidden="true"
            className="mt-2 w-full max-w-xl rounded-card bg-abyss/60"
            viewBox="0 0 310 150"
          >
            <path d="M5 112 105 12 305 25 230 143Z" className="fill-line opacity-40" />
            <path
              d={path}
              fill="none"
              stroke="currentColor"
              strokeWidth="4"
              strokeLinecap="round"
              pathLength="1"
              className={`${styles.line} ${after && pairs.length ? styles.delayed : ""} text-success`}
            />
            <circle
              r="5"
              className={`${styles.token} ${after && pairs.length ? styles.delayed : ""} fill-ink`}
              style={{ offsetPath: `path("${path}")` }}
            />
          </svg>
        )}
      </div>
      {route.status === "no_route" ? (
        <p role="status">No modeled route for this selection.</p>
      ) : (
        <details>
          <summary className="flex min-h-11 cursor-pointer items-center font-semibold">
            Text directions
          </summary>
          <ol className="list-decimal space-y-1 pl-5">
            <li>Start at A.</li>
            {route.edge_ids.map((id, index) => (
              <li key={`${id}-${index}`}>
                Follow segment {index + 1}
                {edges.has(id) ? ` for ${formatNumber(edges.get(id)!.length_m)} m` : ""}.
              </li>
            ))}
            <li>
              Arrive at B
              {route.status === "uncertain" ? " if the unverified barriers are absent" : ""}.
            </li>
          </ol>
        </details>
      )}
      {[...hotspots.values()].map((barrier) => {
        const fix = pairs.find((pair) => pair.barrier.id === barrier.id)?.repair;
        return (
          <details key={barrier.id} className="rounded-card border border-line px-3">
            <summary className="flex min-h-11 cursor-pointer items-center font-semibold">
              {label(barrier.type)} ({barrier.id})
            </summary>
            <p className="pb-3">
              {barrier.verified ? "Verified barrier." : "Unverified barrier."}{" "}
              {after && fix ? ` Modeled repair: ${repairName(network, fix.id)}.` : ""}
            </p>
          </details>
        );
      })}
      {path && (
        <button
          type="button"
          className="af-button-secondary motion-reduce:hidden"
          onClick={() => setReplay((count) => count + 1)}
        >
          Play the trip again
        </button>
      )}
      <p className="text-small text-muted">
        Schematic directions from the modeled network. Check conditions before traveling.
      </p>
    </section>
  );
}
