"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import type { RouteScene3D } from "@/components/scene/route-scene";
import { useScene } from "@/components/scene/use-scene";
import { Segments } from "@/components/ui/Segments";
import { BARRIER_TYPE_LABELS, type BarrierType } from "@/lib/barriers";
import { formatNumber, type Network } from "@/lib/planning-api";
import type { RouteAnalysis, RouteBarrier } from "@/lib/routing-api";
import {
  FRAME,
  boardMarkers,
  pinPlace,
  repairOf,
  routeBarriers,
  routeBoard,
  type BoardMarker,
  type RouteBoard,
  type RouteView,
} from "./route-board";
import { RouteCutaway } from "./RouteCutaway";
import { RouteDrawing } from "./RouteDrawing";

const VIEWS = [
  { value: "before", label: "Before repairs" },
  { value: "after", label: "After repairs" },
] as const;
const STATUS_NOTES: Readonly<Partial<Record<RouteAnalysis["current"]["status"], string>>> = {
  no_route: "No modeled route for this selection.",
  uncertain: "This route works only if the unverified barriers on it are not there.",
};
const DETAIL_ID = "route-barrier-detail";
/** The repairs come up for 300 ms, then the trip takes 600. */
const SETS_OFF_MS = 300;
const TRIP_MS = 600;

const barrierLabel = (type: string) => BARRIER_TYPE_LABELS[type as BarrierType] ?? "Step";

/** The trip that was checked, on a small street board, with what blocks it and what would fix it. */
export function RouteScene({
  analysis,
  network,
}: {
  readonly analysis: RouteAnalysis;
  readonly network: Network;
}) {
  const [view, setView] = useState<RouteView>("after");
  const [replay, setReplay] = useState(0);
  const board = routeBoard(analysis, network);
  const barriers = routeBarriers(analysis);
  // What the model says to repair comes first.
  const [pickedId, setPickedId] = useState(
    () => (barriers.find(({ id }) => repairOf(analysis, network, id)) ?? barriers[0])?.id,
  );
  const picked = barriers.find(({ id }) => id === pickedId);
  const route = view === "after" ? analysis.after_repairs : analysis.current;
  const places = board ? boardMarkers(board) : new Map<string, BoardMarker>();
  const markers = barriers.map((barrier, index) => (
    <Marker
      key={barrier.id}
      number={index + 1}
      barrier={barrier}
      place={places.get(barrier.id)?.place}
      isRepaired={view === "after" && Boolean(repairOf(analysis, network, barrier.id))}
      isPicked={barrier === picked}
      onPick={() => setPickedId(barrier.id)}
    />
  ));

  return (
    <section aria-label="Route visualization" className="mt-8">
      <Segments
        label="Show the trip before or after the repairs"
        segments={VIEWS}
        value={view}
        onChange={setView}
        className="w-fit max-w-full"
      />
      <div className="mt-4 grid gap-6 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] lg:gap-10">
        <div className="min-w-0">
          {board ? (
            <Board board={board} view={view} replay={replay}>
              <svg
                aria-hidden="true"
                viewBox={`${FRAME.left} ${FRAME.top} ${FRAME.width} ${FRAME.height}`}
                className="pointer-events-none absolute inset-0 size-full stroke-ink"
              >
                {[...places].map(([id, { stem }]) => (
                  <path key={id} d={`M${stem.map((point) => point.join(" ")).join("L")}`} />
                ))}
              </svg>
              {markers.filter((_, index) => places.has(barriers[index]!.id))}
            </Board>
          ) : null}
          <div className="mt-3 flex flex-wrap gap-2 empty:hidden">
            {markers.filter((_, index) => !places.has(barriers[index]!.id))}
          </div>
          <p role="status" className="font-semibold text-ink not-empty:mt-3">
            {STATUS_NOTES[route.status]}
          </p>
          <p className="mt-2 max-w-[62ch] text-small text-muted">
            Modeled trip on an illustrative street: the homes and trees are made up. Check
            conditions before traveling.
          </p>
          {route.status === "no_route" ? null : (
            <button
              type="button"
              className="af-button-secondary mt-3 motion-reduce:hidden"
              onClick={() => setReplay((count) => count + 1)}
            >
              Play the trip again
            </button>
          )}
        </div>
        <div className="min-w-0">
          <div id={DETAIL_ID} aria-live="polite">
            {picked ? (
              <RouteCutaway
                key={picked.id}
                barrier={picked}
                repair={repairOf(analysis, network, picked.id)}
                network={network}
              />
            ) : (
              <p className="text-muted">The model returned no barrier on this trip.</p>
            )}
          </div>
          {route.status === "no_route" ? null : <Directions route={route} network={network} />}
        </div>
      </div>
    </section>
  );
}

function Board({
  board,
  view,
  replay,
  children,
}: {
  readonly board: RouteBoard;
  readonly view: RouteView;
  /** Goes up when the trip should be played again. */
  readonly replay: number;
  readonly children: ReactNode;
}) {
  const startedAt = useRef(0);
  const { boxRef, canvasRef, canvasKey, sceneRef, state } = useScene<RouteScene3D>({
    build: async (canvas, { isStill }) => {
      const { createRouteScene } = await import("@/components/scene/route-scene");
      return createRouteScene(canvas, { board, isStill });
    },
    // The flat drawing has set off already, so the trip goes on from there and is not told twice.
    onReady: (scene) => {
      const since = performance.now() - startedAt.current - SETS_OFF_MS;
      scene.show(view, Math.min(1, Math.max(0, since / TRIP_MS)));
    },
  });
  useEffect(() => {
    startedAt.current = performance.now();
    sceneRef.current?.show(view, 0);
  }, [view, replay, sceneRef]);
  const isLive = state !== "drawing";
  return (
    <div
      ref={boxRef}
      className="relative w-full max-w-2xl"
      style={{ aspectRatio: `${FRAME.width} / ${FRAME.height}` }}
    >
      {isLive ? null : <RouteDrawing key={`${view} ${replay}`} board={board} view={view} />}
      <canvas
        key={canvasKey}
        ref={canvasRef}
        aria-hidden="true"
        data-street={state}
        className={`absolute inset-0 size-full ${isLive ? "" : "invisible"}`}
      />
      {board.ends.map((end, index) => (
        <span
          key={index}
          aria-hidden="true"
          style={pinPlace(end)}
          className="absolute grid size-7 -translate-1/2 place-items-center rounded-full bg-ink text-caption font-extrabold text-abyss after:absolute after:top-full after:h-2 after:w-0.5 after:bg-ink"
        >
          {index ? "B" : "A"}
        </span>
      ))}
      {children}
    </div>
  );
}

function Marker({
  number,
  barrier,
  place,
  isRepaired,
  isPicked,
  onPick,
}: {
  readonly number: number;
  readonly barrier: RouteBarrier;
  /** Where it stands on the board; without one it is a button in a row. */
  readonly place: CSSProperties | undefined;
  readonly isRepaired: boolean;
  readonly isPicked: boolean;
  readonly onPick: () => void;
}) {
  const looks = isRepaired
    ? "bg-lamp text-on-lamp"
    : "bg-abyss text-blocked shadow-[inset_0_0_0_2px_var(--color-blocked)]";
  return (
    <button
      type="button"
      aria-pressed={isPicked}
      aria-controls={DETAIL_ID}
      aria-label={`Barrier ${number}: ${barrierLabel(barrier.type)}${isRepaired ? ", repaired" : ""}`}
      onClick={onPick}
      style={place}
      className={`group grid size-8 cursor-pointer touch-manipulation place-items-center rounded-full sm:size-10 ${place ? "absolute -translate-1/2" : ""}`}
    >
      <span
        className={`grid size-7 place-items-center rounded-full text-caption font-extrabold tabular-nums transition-[scale] duration-150 group-hover:scale-115 ${looks} ${
          isPicked ? "scale-115 outline-3 outline-offset-2 outline-ink" : ""
        }`}
      >
        {number}
      </span>
    </button>
  );
}

function Directions({
  route,
  network,
}: {
  readonly route: RouteAnalysis["current"];
  readonly network: Network;
}) {
  const lengths = new Map(network.edges.map((edge) => [edge.id, edge.length_m]));
  return (
    <details className="af-divider mt-5 border-t pt-2">
      <summary className="flex min-h-11 cursor-pointer items-center font-semibold">
        Text directions
      </summary>
      <ol className="max-h-72 list-decimal space-y-1 overflow-y-auto pl-6" tabIndex={0}>
        <li>Start at A.</li>
        {route.edge_ids.map((id, index) => (
          <li key={`${id}-${index}`}>
            Follow segment {index + 1}
            {lengths.has(id) ? ` for ${formatNumber(lengths.get(id)!)} m` : ""}.
          </li>
        ))}
        <li>
          Arrive at B{route.status === "uncertain" ? " if the unverified barriers are absent" : ""}.
        </li>
      </ol>
    </details>
  );
}
