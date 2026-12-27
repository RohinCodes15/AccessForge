import { repairName, type Network } from "@/lib/planning-api";
import { pushApart } from "./push-apart";

const SCALE = 3.2; // SVG units per modeled meter; grid blocks are 25 m.
/** Drawing size in SVG units at which marks keep their plain size; larger networks grow them. */
const PLAIN_SPAN = 420;
const PADDING = 28;
const NODE_RADIUS = 5;
const MARKER = 9;
/** Barriers on corners a few meters apart still get a mark each, this far from center to center. */
const MARKER_GAP = 21;
/** How far A and B rise above the drawing's usual edge. */
const TRIP_END_HEIGHT = 12;
/** A route lights up this much later at each corner. */
const CORNER_MS = 140;
/** Above this many corners the streets speak for themselves: small marks, no letters. */
const MOST_LETTERED = 60;

/** One trip to draw on the network, by corner id. */
export type DiagramTrip = {
  readonly start?: string;
  readonly end?: string;
  /** Every corner of the route, in order; empty when there is none. */
  readonly before: readonly string[];
  readonly after: readonly string[];
};

/** Schematic of the network. The repair table beside it carries the same facts. */
export function NetworkDiagram({
  network,
  selected,
  synthetic,
  trip,
  className = "af-card",
}: {
  readonly network: Network;
  readonly selected: readonly string[];
  readonly synthetic: boolean;
  readonly trip?: DiagramTrip;
  readonly className?: string;
}) {
  const isLettered = network.nodes.length <= MOST_LETTERED;
  const span = Math.max(...network.nodes.map((node) => node.x_m * SCALE), 0);
  const grow = Math.max(1, span / PLAIN_SPAN);
  const padding = PADDING * grow;
  // A and B stand above their corners.
  const top = padding + (trip ? TRIP_END_HEIGHT : 0);
  const at = new Map(
    network.nodes.map((node) => [
      node.id,
      { x: padding + node.x_m * SCALE, y: top + node.y_m * SCALE },
    ]),
  );
  const width = span + 2 * padding;
  const height = Math.max(...[...at.values()].map((point) => point.y)) + padding + 14 * grow;
  const repairOf = new Map(
    network.repairs.flatMap((repair) => repair.barrier_ids.map((id) => [id, repair.id] as const)),
  );
  const barrierOnEdge = new Map(
    network.barriers.flatMap((barrier) =>
      barrier.edge_id ? [[barrier.edge_id, barrier] as const] : [],
    ),
  );
  // Fremont curbs sit on corners (nodes), not on segments.
  const barrierOnNode = new Map(
    network.barriers.flatMap((barrier) =>
      barrier.node_id ? [[barrier.node_id, barrier] as const] : [],
    ),
  );
  const cornerBarriers = [...barrierOnNode].flatMap(([nodeId, barrier]) => {
    const point = at.get(nodeId);
    return point ? [{ nodeId, barrier, point }] : [];
  });
  const marks = pushApart(
    cornerBarriers.map(({ point }) => point),
    MARKER_GAP * grow,
  );
  const origins = new Set(network.origins.map((origin) => origin.node_id));
  const destinations = new Set(network.destinations.map((item) => item.node_id));
  const fixed = network.barriers.filter((b) => selected.includes(repairOf.get(b.id) ?? "")).length;

  return (
    <figure className={`flex min-w-0 flex-col justify-between p-5 sm:p-7 ${className}`}>
      <svg
        role="img"
        aria-label={`Schematic of the ${synthetic ? "synthetic" : "Fremont pilot"} network: ${network.nodes.length} corners, ${network.edges.length} segments, ${network.barriers.length} barriers, ${fixed} repaired in this plan. The repair table lists the same information.`}
        viewBox={`0 0 ${width} ${height}`}
        className="af-night mx-auto my-auto block max-h-112 w-full rounded-card p-4"
      >
        {trip ? <TripLines at={at} trip={trip} grow={grow} /> : null}
        {network.edges.map((edge) => {
          const from = at.get(edge.u);
          const to = at.get(edge.v);
          if (!from || !to) return null;
          const barrier = barrierOnEdge.get(edge.id);
          const repairId = barrier ? repairOf.get(barrier.id) : undefined;
          const isFixed = repairId !== undefined && selected.includes(repairId);
          const midX = (from.x + to.x) / 2;
          const midY = (from.y + to.y) / 2;
          return (
            <g key={edge.id}>
              <line
                x1={from.x}
                y1={from.y}
                x2={to.x}
                y2={to.y}
                stroke="currentColor"
                strokeWidth={(barrier && !isFixed ? 2 : 3) * grow}
                strokeDasharray={barrier && !isFixed ? `${4 * grow} ${5 * grow}` : undefined}
                className={barrier ? (isFixed ? "text-success" : "text-error") : "text-control"}
                opacity={barrier ? 1 : 0.85}
              />
              {barrier ? (
                <g className={isFixed ? "text-success" : "text-error"}>
                  <rect
                    x={midX - MARKER}
                    y={midY - MARKER}
                    width={MARKER * 2}
                    height={MARKER * 2}
                    rx={isFixed ? MARKER : 3}
                    fill="var(--color-surface)"
                    stroke="currentColor"
                    strokeWidth="2"
                  />
                  <Label x={midX} y={midY} size={11} text={isFixed ? "✓" : "✕"} />
                  <text
                    x={midX}
                    y={midY - MARKER - 4}
                    textAnchor="middle"
                    fontSize="10"
                    fontWeight="600"
                    fill="currentColor"
                    // A gap in the street behind the name keeps it readable.
                    stroke="var(--color-canvas)"
                    strokeWidth="4"
                    paintOrder="stroke"
                  >
                    {repairId ? repairName(network, repairId) : ""}
                  </text>
                </g>
              ) : null}
            </g>
          );
        })}
        {network.nodes.map((node) => {
          const point = at.get(node.id);
          if (!point || barrierOnNode.has(node.id)) return null;
          const letter = origins.has(node.id) ? "H" : destinations.has(node.id) ? "D" : "";
          return isLettered ? (
            <LetteredNode key={node.id} {...point} letter={letter} />
          ) : letter ? (
            <Dot key={node.id} {...point} size={NODE_RADIUS * grow} isHome={letter === "H"} />
          ) : null;
        })}
        {cornerBarriers.map(({ nodeId, barrier }, index) => {
          const point = marks[index]!;
          const isFixed = selected.includes(repairOf.get(barrier.id) ?? "");
          return (
            <g key={nodeId} className={isFixed ? "text-success" : "text-error"}>
              <circle
                cx={point.x}
                cy={point.y}
                r={MARKER * grow}
                fill="var(--color-surface)"
                stroke="currentColor"
                strokeWidth={2 * grow}
              />
              <Label {...point} size={11 * grow} text={isFixed ? "✓" : "✕"} />
            </g>
          );
        })}
        {trip
          ? [trip.start, trip.end].map((nodeId, index) => {
              const point = nodeId ? at.get(nodeId) : undefined;
              return point ? (
                <TripEnd key={`${nodeId} ${index}`} {...point} letter={index ? "B" : "A"} />
              ) : null;
            })
          : null}
      </svg>
      <figcaption className="mt-5 text-small text-muted">
        {synthetic
          ? "H marks where modeled trips start (homes), D marks destinations. A dashed segment with ✕ has a barrier that stays; a solid segment with ✓ is repaired in this plan. Fictional layout, not a map of any real place."
          : "White squares are census blocks where modeled trips start, lilac dots are destinations. A circle with ✕ is a raised curb that stays; ✓ is repaired in this plan. Schematic of the OpenStreetMap pilot network around Fremont BART, north up, not to a map scale you can measure."}
      </figcaption>
    </figure>
  );
}

type Point = { readonly x: number; readonly y: number };

/** Both routes under the streets, lighting up corner by corner: the same line styles as the map. */
function TripLines({
  at,
  trip,
  grow,
}: {
  readonly at: ReadonlyMap<string, Point>;
  readonly trip: DiagramTrip;
  readonly grow: number;
}) {
  return [
    { corners: trip.after, className: "stroke-route/70", width: 15 },
    { corners: trip.before, className: "stroke-ink", width: 7 },
  ].flatMap(({ corners, className, width }) =>
    corners.slice(1).map((corner, index) => {
      const from = at.get(corners[index]!);
      const to = at.get(corner);
      if (!from || !to) return null;
      return (
        <line
          key={`${className} ${index}`}
          x1={from.x}
          y1={from.y}
          x2={to.x}
          y2={to.y}
          strokeWidth={width * grow}
          strokeLinecap="round"
          className={`af-fade ${className}`}
          style={{ animationDelay: `${index * CORNER_MS}ms` }}
        />
      );
    }),
  );
}

/** A or B, dropped above its corner so that the corner's own letter stays readable. */
function TripEnd({ x, y, letter }: Point & { readonly letter: string }) {
  return (
    <g className="af-drop" style={{ transformOrigin: `${x}px ${y}px` }}>
      <path d={`M${x - 5} ${y - 14}h10l-5 7z`} className="fill-lamp" />
      <circle cx={x} cy={y - 22} r={11} className="fill-lamp stroke-ink" strokeWidth={1.5} />
      <g className="text-on-lamp">
        <Label x={x} y={y - 22} size={13} text={letter} />
      </g>
    </g>
  );
}

/** Text centered on a point. */
function Label({ x, y, size, text }: Point & { readonly size: number; readonly text: string }) {
  return (
    <text
      x={x}
      y={y + size * 0.36}
      textAnchor="middle"
      fontSize={size}
      fontWeight="700"
      fill="currentColor"
    >
      {text}
    </text>
  );
}

/** A corner of a small network, with H for homes and D for destinations. */
function LetteredNode({ x, y, letter }: Point & { readonly letter: string }) {
  return (
    <g>
      <circle
        cx={x}
        cy={y}
        r={letter ? NODE_RADIUS + 5 : NODE_RADIUS}
        className={letter === "H" ? "fill-ink" : letter ? "fill-place-community" : "fill-control"}
      />
      {letter ? (
        <g className="text-canvas">
          <Label x={x} y={y} size={11} text={letter} />
        </g>
      ) : null}
    </g>
  );
}

/** Homes are square and destinations round, so the two differ without their colours. */
function Dot({ x, y, size, isHome }: Point & { readonly size: number; readonly isHome: boolean }) {
  return isHome ? (
    <rect
      x={x - size * 0.8}
      y={y - size * 0.8}
      width={size * 1.6}
      height={size * 1.6}
      className="fill-ink"
    />
  ) : (
    <circle cx={x} cy={y} r={size * 0.85} className="fill-place-community" />
  );
}
