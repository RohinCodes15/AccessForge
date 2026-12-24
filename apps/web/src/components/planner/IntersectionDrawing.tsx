import type { Ref } from "react";
import { boxFaces, GROUND, project, shape, windows, type Box } from "@/components/home/iso";
import { Solid, Tree } from "@/components/home/StoryCorner";
import {
  above,
  beside,
  BLOCKS,
  CURB,
  FRAME,
  MARKER_HEIGHT,
  markerFoot,
  patch,
  SPOTS,
  TILE,
  type ShownRepair,
  type Spot,
} from "./intersection";
import type { PlanView } from "./plan-pins";

const BASE = 20;
const HOMES: readonly Box[] = [
  { x: 14, y: 10, width: 112, depth: 58, height: 66 },
  { x: 338, y: 8, width: 88, depth: 62, height: 48 },
  { x: 10, y: 358, width: 76, depth: 66, height: 44 },
];
const TREES = [
  [62, 216],
  [22, 216],
  [350, 216],
  [404, 216],
  [350, 372],
  [404, 356],
  [388, 412],
] as const;
/** Where the stripes of the six half crossings start. */
const STRIPES_OVER_LANES = [124, 135, 146, 157, 168, 179].flatMap((y) =>
  [y, y + 128].flatMap((at) => [156, 292].map((x) => [x, at] as const)),
);
const STRIPES_OVER_SIDE_STREET = [184, 197, 210, 223, 236, 249, 262].flatMap((x) =>
  [44, 388].map((y) => [x, y] as const),
);
/** How far a ramp reaches into the street, and half its width. */
const RAMP = { reach: 18, half: 16 } as const;
/** A new slab lies behind the curb. */
const SLAB = { from: -34, to: -8, half: 14, thick: 2 } as const;

/** The street before any repair, which no result changes, and the repairs a plan selected on it. */
export function IntersectionDrawing({
  ref,
  repairs,
  view,
}: {
  readonly ref: Ref<SVGSVGElement>;
  readonly repairs: readonly ShownRepair[];
  readonly view: PlanView;
}) {
  // What stands further back is drawn first.
  const byDepth = repairs.toSorted((a, b) => a.spot.x + a.spot.y - b.spot.x - b.spot.y);
  return (
    <svg
      ref={ref}
      aria-hidden="true"
      viewBox={`${FRAME.left} ${FRAME.top} ${FRAME.width} ${FRAME.height}`}
      className="block w-full"
    >
      <Street />
      {byDepth.map((repair) => (
        <Repair key={repair.id} repair={repair} isRepaired={view === "after"} />
      ))}
      {TREES.map(([x, y]) => (
        <Tree key={`${x},${y}`} at={project(x, y)} />
      ))}
    </svg>
  );
}

function Street() {
  const ground = boxFaces({ ...TILE, height: BASE }, -CURB - BASE);
  return (
    <>
      <path d={ground.left} className="fill-raised" />
      <path d={ground.right} className="fill-line" />
      <path d={ground.roof} className="fill-abyss" />
      <g transform={`translate(0 ${CURB}) ${GROUND}`} className="fill-ink/30">
        {STRIPES_OVER_LANES.map(([x, y]) => (
          <rect key={`${x},${y}`} x={x - 14} y={y} width={28} height={6} />
        ))}
        {STRIPES_OVER_SIDE_STREET.map(([x, y]) => (
          <rect key={`${x},${y}`} x={x} y={y - 14} width={6} height={28} />
        ))}
      </g>
      {BLOCKS.map((block) => (
        <g key={`${block.x},${block.y}`}>
          <Solid box={block} base={-CURB} tone="curb" />
          {/* Lighter than the card behind it. */}
          <path d={boxFaces(block, -CURB).roof} className="fill-control/30" />
        </g>
      ))}
      <g transform={GROUND} className="fill-success-soft">
        <rect x={8} y={200} width={86} height={32} rx={14} />
        <rect x={334} y={200} width={98} height={32} rx={14} />
        <rect x={326} y={330} width={104} height={100} rx={14} />
      </g>
      {HOMES.map((home) => (
        <g key={`${home.x},${home.y}`}>
          <Solid box={home} tone="home" />
          <path d={windows(home).join("")} className="fill-lamp-hot/45" />
        </g>
      ))}
    </>
  );
}

/** Both states are always there, so a repair can come up while its barrier still stands. */
function Repair({
  repair: { type, spot },
  isRepaired,
}: {
  readonly repair: ShownRepair;
  readonly isRepaired: boolean;
}) {
  const clipId = `repair-ground-${SPOTS.indexOf(spot)}`;
  const isRamp = type === "missing_curb_ramp";
  const footprint = isRamp
    ? patch(spot, 0, RAMP.reach, RAMP.half, -CURB)
    : patch(spot, SLAB.from, SLAB.to, SLAB.half, 0);
  const marker = markerFoot(spot);
  return (
    <g data-repair={type}>
      <g data-part="barrier" opacity={isRepaired ? 0 : 1}>
        {isRamp ? (
          <RaisedCurb spot={spot} />
        ) : type === "obstruction" ? (
          <Obstacle spot={spot} />
        ) : (
          <BrokenSlab spot={spot} />
        )}
      </g>
      <clipPath id={clipId}>
        <path d={above(footprint)} />
      </clipPath>
      <g clipPath={`url(#${clipId})`} opacity={isRepaired ? 1 : 0}>
        <g data-part="repair">{isRamp ? <Ramp spot={spot} /> : <NewSlab spot={spot} />}</g>
      </g>
      <path
        d={`M${marker[0]} ${marker[1]}v${-MARKER_HEIGHT}`}
        className="stroke-ink/70"
        strokeWidth={2.5}
      />
    </g>
  );
}

function Ramp({ spot }: { readonly spot: Spot }) {
  const at = beside(spot);
  const { reach, half } = RAMP;
  const slope = (out: number, along: number) => at(out, along, (-CURB * out) / reach);
  const band = (from: number, to: number) =>
    shape(slope(from, -half), slope(from, half), slope(to, half), slope(to, -half));
  return (
    <>
      <path
        d={shape(at(0, half, 0), at(reach, half, -CURB), at(0, half, -CURB))}
        className="fill-[#8fabb1]"
      />
      <path d={band(0, reach)} className="fill-ink" />
      {/* The bumpy strip that tells a cane where the street begins. */}
      <path d={band(reach * 0.45, reach * 0.9)} className="fill-lamp" />
    </>
  );
}

function NewSlab({ spot }: { readonly spot: Spot }) {
  const { from, to, half, thick } = SLAB;
  return (
    <>
      <path d={shape(...patch(spot, from, to, half, 0))} className="fill-[#8fabb1]" />
      <path d={shape(...patch(spot, from, to, half, thick))} className="fill-ink" />
      <path
        d={shape(...patch(spot, from + 5, to - 5, half - 5, thick))}
        className="fill-none stroke-lamp"
        strokeWidth={3}
      />
    </>
  );
}

/** A box between two distances from the curb, in the colour of what blocks the way. */
function Blocker({
  spot,
  from,
  to,
  half,
  base,
  height,
}: {
  readonly spot: Spot;
  readonly from: number;
  readonly to: number;
  readonly half: number;
  readonly base: number;
  readonly height: number;
}) {
  const [[x0, y0], [x1, y1]] = [beside(spot)(from, -half, 0), beside(spot)(to, half, 0)];
  const { roof, left, right } = boxFaces(
    {
      x: Math.min(x0, x1),
      y: Math.min(y0, y1),
      width: Math.abs(x1 - x0),
      depth: Math.abs(y1 - y0),
      height,
    },
    base,
  );
  return (
    <>
      <path d={left} className="fill-[#d96f5e]" />
      <path d={right} className="fill-[#b95647]" />
      <path d={roof} className="fill-blocked" />
    </>
  );
}

/** A curb with no way down: the near ones show their face, the far ones only their top. */
function RaisedCurb({ spot }: { readonly spot: Spot }) {
  const facesReader = spot.toStreet[0] + spot.toStreet[1] > 0;
  return (
    <Blocker
      spot={spot}
      from={-6}
      to={0}
      half={RAMP.half}
      base={facesReader ? -CURB : 0}
      height={facesReader ? CURB + 5 : 5}
    />
  );
}

const Obstacle = ({ spot }: { readonly spot: Spot }) => (
  <Blocker spot={spot} from={-28} to={-14} half={7} base={0} height={22} />
);

/** Two halves of a slab, one pushed up. */
const BrokenSlab = ({ spot }: { readonly spot: Spot }) => (
  <>
    <Blocker spot={spot} from={-34} to={-22} half={14} base={0} height={8} />
    <Blocker spot={spot} from={-19} to={-8} half={14} base={0} height={2} />
  </>
);
