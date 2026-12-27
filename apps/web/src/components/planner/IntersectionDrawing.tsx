import type { Ref } from "react";
import {
  above,
  CELL,
  CURB,
  FRAME,
  looksOf,
  LOOKS,
  MARKER_HEIGHT,
  markerFoot,
  patch,
  PICTURES,
  SPOTS,
  type Look,
  type ShownRepair,
  type Spot,
} from "./intersection";
import type { PlanView } from "./plan-pins";

/** The ground that a repair comes up through: from inland to the street, and half its width. */
const RAMP_GROUND = { from: -37, to: 2, half: 28 } as const;
const SLAB_GROUND = { from: -37, to: -5, half: 16 } as const;

/** The street, which no result changes, with the repairs of a plan and the barriers it leaves. */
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
      <image
        href={PICTURES.street}
        x={FRAME.left}
        y={FRAME.top}
        width={FRAME.width}
        height={FRAME.height}
      />
      {byDepth.map((repair) =>
        repair.isSelected ? (
          <Repair key={repair.id} repair={repair} isRepaired={view === "after"} />
        ) : (
          <Cell key={repair.id} spot={repair.spot} look={looksOf(repair.type).barrier} />
        ),
      )}
    </svg>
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
  const { barrier, repair } = looksOf(type);
  const { from, to, half } = repair === "ramp" ? RAMP_GROUND : SLAB_GROUND;
  const footprint = [
    ...patch(spot, from, from, half, 0),
    ...patch(spot, to, to, half, to > 0 ? -CURB : 0),
  ];
  const [x, y] = markerFoot(spot);
  return (
    <g data-repair={type}>
      <g data-part="barrier" opacity={isRepaired ? 0 : 1}>
        <Cell spot={spot} look={barrier} />
      </g>
      <clipPath id={clipId}>
        <path d={above(footprint)} />
      </clipPath>
      <g clipPath={`url(#${clipId})`} opacity={isRepaired ? 1 : 0}>
        <g data-part="repair">
          <Cell spot={spot} look={repair} />
        </g>
      </g>
      <path d={`M${x} ${y}v${-MARKER_HEIGHT}`} className="stroke-lamp" strokeWidth={2} />
    </g>
  );
}

/** One picture of the sheet, laid over the street at its own spot. */
function Cell({ spot, look }: { readonly spot: Spot; readonly look: Look }) {
  const { width, height, foot } = CELL;
  const [x, y] = markerFoot(spot);
  return (
    <svg
      data-look={look}
      x={x - width / 2}
      y={y - foot}
      width={width}
      height={height}
      viewBox={`${SPOTS.indexOf(spot) * width} ${LOOKS.indexOf(look) * height} ${width} ${height}`}
    >
      <image href={PICTURES.repairs} width={width * SPOTS.length} height={height * LOOKS.length} />
    </svg>
  );
}
