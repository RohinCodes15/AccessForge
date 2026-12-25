"use client";

import { useState } from "react";
import { BARRIER_TYPE_LABELS, type BarrierType } from "@/lib/barriers";
import { formatNumber, repairName, type Network } from "@/lib/planning-api";
import type { RouteAnalysis } from "@/lib/routing-api";
import styles from "./route-scene.module.css";

const STATE_BUTTON =
  "af-button-secondary min-h-11 aria-pressed:border-lamp aria-pressed:bg-lamp aria-pressed:text-on-lamp";

/** Networks also call one step or several a barrier; the block shows it as a curb without a ramp. */
const STEPS = ["step", "steps"];
const isStep = (type: string) => STEPS.includes(type);

/** The block of street, before and after, that shows a barrier. Null for a type nobody has drawn. */
function looksOf(type: string): readonly [before: string, after: string] | null {
  if (isStep(type) || type === "missing_curb_ramp") return ["missing_curb_ramp", "fixed_ramp"];
  return type in BARRIER_TYPE_LABELS ? [type, "fixed_walk"] : null;
}

type Point = readonly [x: number, y: number];

function scenePoints(ids: readonly string[], network: Network): readonly Point[] | null {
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
  return projected.map(([x, y]) => [24 + (x - left) * scale, 28 + (y - top) * scale]);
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
  const points = route.status === "no_route" ? null : scenePoints(route.node_ids, network);
  const path = points?.map(([x, y], index) => `${index === 0 ? "M" : "L"} ${x} ${y}`).join(" ");
  const edges = new Map(network.edges.map((edge) => [edge.id, edge]));
  const hotspots = new Map(
    [...route.barriers_on_route, ...(after ? pairs.map(({ barrier }) => barrier) : blockers)].map(
      (barrier) => [barrier.id, barrier],
    ),
  );
  const label = (type: string) =>
    BARRIER_TYPE_LABELS[type as BarrierType] ?? (isStep(type) ? "Step" : type);
  const looks = pairs.length > 0 ? looksOf(pairs[0].barrier.type) : null;

  return (
    <section aria-label="Route visualization" className="mt-6 space-y-4">
      <div role="group" aria-label="Route state" className="flex flex-wrap gap-2">
        <button
          type="button"
          className={STATE_BUTTON}
          aria-pressed={!after}
          onClick={() => setAfter(false)}
        >
          Before repairs
        </button>
        <button
          type="button"
          className={STATE_BUTTON}
          aria-pressed={after}
          onClick={() => setAfter(true)}
        >
          After repairs
        </button>
      </div>
      <div key={`${after}-${replay}`}>
        {after && pairs.length > 0 && (
          <div
            className={`${styles.cutaway} flex max-w-xl flex-wrap items-center gap-x-4 gap-y-2 rounded-card border border-line p-3`}
          >
            {looks?.map((look) => (
              // eslint-disable-next-line @next/next/no-img-element -- small and already sized
              <img
                key={look}
                src={`/pictures/curb-${look}.webp`}
                alt=""
                width={640}
                height={480}
                loading="lazy"
                className="h-24 w-32 object-contain sm:h-30 sm:w-40"
              />
            ))}
            <p className="min-w-40 flex-1">
              Blocking barrier and recommended repair
              {looks ? (
                <span className="block text-small text-muted">
                  Illustrative pictures, not this place.
                </span>
              ) : null}
            </p>
          </div>
        )}
        {points && path && (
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
            {[points[0], points.at(-1)!].map(([x, y], index) => (
              <text
                key={index}
                x={x}
                y={y - 11}
                textAnchor="middle"
                className="fill-ink text-[0.8125rem] font-bold"
              >
                {index === 0 ? "A" : "B"}
              </text>
            ))}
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
