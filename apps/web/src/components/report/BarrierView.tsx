import { memo, type ReactNode } from "react";
import type { BarrierType } from "@/lib/barriers";

// One street corner per barrier type, seen from a wheelchair, as a camera would frame it. Drawn in
// perspective on a 400 by 400 frame whose middle 400 by 300 also stands alone as a small picture.

const VANISH = { x: 200, y: 165 };
/** How high the eye is above the pavement, in pixels at distance 1. */
const EYE = 235;
const FAR = 14;
const NEAR = 0.88;
const PAVEMENT = { left: -230, right: 170, curb: 196 };
const WIDE = 1600;
/** Where one paving slab ends and the next begins. */
const JOINTS = [1.02, 1.25, 1.6, 2.1, 2.9, 4.3, 7] as const;

/** A point on the street, `side` pixels right of the middle and `up` pixels high, `away` from us. */
function at(side: number, away: number, up = 0): string {
  return `${(VANISH.x + side / away).toFixed(1)} ${(VANISH.y + (EYE - up) / away).toFixed(1)}`;
}
const shape = (...points: readonly string[]) => `M${points.join("L")}z`;
/** A strip of ground between two sides, from one distance to another. */
const strip = (left: number, right: number, from: number, to: number, up = 0) =>
  shape(at(left, from, up), at(right, from, up), at(right, to, up), at(left, to, up));

/** Roofs behind everything: x, width, height, and a lit window. */
const ROOFS = [
  [18, 46, 34, 38],
  [60, 34, 58, 72],
  [98, 40, 40, 116],
  [142, 30, 70, 152],
  [226, 36, 52, 244],
  [266, 28, 78, 278],
  [298, 50, 44, 322],
  [350, 40, 62, 366],
] as const;

function Roofs() {
  return (
    <>
      {ROOFS.map(([x, width, height, window]) => (
        <g key={x}>
          <path
            d={`M${x} ${VANISH.y + 4}v${-height}h${width}v${height}z`}
            className="fill-surface"
          />
          <path d={`M${window} ${VANISH.y - height + 12}h7v8h-7z`} className="fill-lamp-hot/90" />
        </g>
      ))}
    </>
  );
}

function StreetLamp() {
  return (
    <>
      <path
        d="M92 292V74a16 16 0 0 1 16-16h20"
        className="fill-none stroke-control"
        strokeWidth={7}
      />
      <path d="M120 52h36a7 7 0 0 1 0 13h-36z" className="fill-lamp-hot" />
      <path d="M122 65L84 330H258L154 65z" className="fill-lamp-hot/14" />
    </>
  );
}

/** Grass, pavement, curb and road running away from us, with the pavement cut where it ends. */
function Street({ end = FAR, children }: { readonly end?: number; readonly children?: ReactNode }) {
  const { left, right, curb } = PAVEMENT;
  return (
    <>
      <path d={strip(-WIDE, WIDE, NEAR, FAR)} className="fill-leaf" />
      <path d={strip(curb, WIDE, NEAR, FAR)} className="fill-abyss" />
      <path
        d={[1, 1.5, 2.3, 3.8].map((away) => strip(430, 460, away, away * 1.25)).join("")}
        className="fill-ink/50"
      />
      <path d={strip(left, right, NEAR, end)} className="fill-control" />
      <path d={strip(right, curb, NEAR, end)} className="fill-ink/85" />
      <path
        d={JOINTS.filter((away) => away < end)
          .map((away) => `M${at(left, away)}L${at(right, away)}`)
          .join("")}
        className="stroke-raised"
        strokeWidth={2.5}
      />
      {children}
    </>
  );
}

/** From the crossing: a curb runs right across the way, with no ramp cut into it. */
function MissingRamp() {
  const curb = 1.72;
  const height = 52;
  return (
    <>
      <path d={strip(-WIDE, WIDE, NEAR, curb)} className="fill-abyss" />
      <path
        d={[
          [0.9, 1.04],
          [1.15, 1.31],
          [1.44, 1.62],
        ]
          .map(([from, to]) => strip(-210, 210, from!, to!))
          .join("")}
        className="fill-ink/80"
      />
      <path d={strip(-WIDE, WIDE, curb, FAR, height)} className="fill-leaf" />
      <path d={strip(-WIDE, WIDE, curb, 2.7, height)} className="fill-control" />
      <path d={strip(-170, 170, curb, FAR, height)} className="fill-control" />
      <path
        d={[1.95, 2.3, 2.7, 3.6, 5.4]
          .map((away) => `M${at(-170, away, height)}L${at(170, away, height)}`)
          .join("")}
        className="stroke-raised"
        strokeWidth={2.5}
      />
      <path
        d={shape(at(-WIDE, curb), at(WIDE, curb), at(WIDE, curb, height), at(-WIDE, curb, height))}
        className="fill-ink"
      />
      <path
        d={`M${at(-WIDE, curb)}L${at(WIDE, curb)}`}
        className="stroke-control"
        strokeWidth={5}
      />
    </>
  );
}

/** A slab has cracked, and one half stands up out of the pavement. */
function BrokenSurface() {
  const crack = [
    [-70, 1.25],
    [-10, 1.35],
    [-64, 1.46],
    [-6, 1.6],
  ] as const;
  const up = 34;
  const edge = (height: number) => crack.map(([side, away]) => at(side, away, height));
  return (
    <Street>
      <path d={strip(PAVEMENT.left, PAVEMENT.right, 1.25, 1.6)} className="fill-canvas" />
      <path
        d={shape(
          at(PAVEMENT.left, 1.25),
          ...crack.map(([s, a]) => at(s - 14, a, -6)),
          at(PAVEMENT.left, 1.6),
        )}
        className="fill-control/80"
      />
      <path d={shape(...edge(up), ...[...edge(0)].reverse())} className="fill-raised" />
      <path
        d={shape(
          at(crack[0][0], 1.25, up),
          at(PAVEMENT.right, 1.25, 8),
          at(PAVEMENT.right, 1.25),
          at(crack[0][0], 1.25),
        )}
        className="fill-line"
      />
      <path
        d={shape(...edge(up), at(PAVEMENT.right, 1.6, 8), at(PAVEMENT.right, 1.25, 8))}
        className="fill-ink/85"
      />
      <path
        d="M52 372l24 -20 -6 -14M250 262l-14 -10 6 -12M120 258l16 -12"
        className="fill-none stroke-raised"
        strokeWidth={3}
        strokeLinejoin="round"
      />
      <path
        d="M118 352l12 -5 7 8 -11 5zM150 366l8 -4 6 6 -8 3zM96 332l7 -3 4 5 -7 3z"
        className="fill-ink/70"
      />
    </Street>
  );
}

/** A traffic cone stands where people walk, and another behind it. */
function Obstruction() {
  return (
    <Street>
      <g transform="translate(232 262) scale(0.5)">
        <Cone />
      </g>
      <g transform="translate(178 322)">
        <Cone />
      </g>
    </Street>
  );
}
function Cone() {
  return (
    <>
      <ellipse cx={14} cy={6} rx={80} ry={13} className="fill-canvas/60" />
      <path d="M-62 -4l16 -12h92l16 12v9H-62z" className="fill-severity-5" />
      <path d="M-40 -14L-9 -142H9L40 -14z" className="fill-severity-4" />
      <path d="M-19 -100h38l6 26h-50zM-31 -52h62l5 20h-72z" className="fill-ink" />
      <path d="M9 -142L40 -14H18L4 -142z" className="fill-canvas/20" />
    </>
  );
}

/** The pavement just stops; a trail worn into the grass goes on. */
function NoSidewalk() {
  const end = 1.85;
  const tufts = [-196, -150, -96, -40, 18, 74, 128, 164];
  return (
    <Street end={end}>
      <path d={strip(PAVEMENT.right, PAVEMENT.curb, end, FAR)} className="fill-ink/85" />
      <path
        d={shape(
          at(-120, end),
          at(40, end),
          at(-10, 3),
          at(20, 5),
          at(0, FAR),
          at(-40, 5),
          at(-130, 3),
        )}
        className="fill-soil"
      />
      <path
        d={shape(
          at(PAVEMENT.left, end),
          at(PAVEMENT.right, end),
          at(PAVEMENT.right, end, -26),
          at(PAVEMENT.left, end, -26),
        )}
        className="fill-raised"
      />
      <path
        d={tufts
          .map((side) => `M${at(side, end)}l-6 -15M${at(side, end)}l1 -19M${at(side, end)}l8 -13`)
          .join("")}
        className="stroke-leaf-lit"
        strokeWidth={3.5}
        strokeLinecap="round"
      />
    </Street>
  );
}

const FOOT = 1.5;
/** Everything on the hill runs toward a point high above the horizon and stops at the crest. */
const HILL_VANISH_Y = 36;
const CREST = 0.72;
/** Houses up the hill, the farthest first: how far up they stand and how wide they are. */
const HILL_HOUSES = [
  [0.6, 62],
  [0.46, 78],
  [0.27, 104],
  [0.02, 140],
] as const;

/** A point on the hill, `share` of the way from its foot toward the vanishing point. */
function hillPoint(side: number, share: number): readonly [number, number] {
  const x = VANISH.x + side / FOOT;
  const y = VANISH.y + EYE / FOOT;
  return [x + (VANISH.x - x) * share, y + (HILL_VANISH_Y - y) * share];
}

/** The pavement climbs away far too steeply; the houses beside it stand on steps. */
function SteepSlope() {
  const { left, right, curb } = PAVEMENT;
  const up = (side: number, share: number) =>
    hillPoint(side, share)
      .map((value) => value.toFixed(1))
      .join(" ");
  const hill = (from: number, to: number) =>
    shape(up(from, 0), up(to, 0), up(to, CREST), up(from, CREST));
  return (
    <Street>
      <path d={hill(-WIDE, left)} className="fill-leaf" />
      <path d={hill(curb, WIDE)} className="fill-canvas" />
      {HILL_HOUSES.map(([share, width]) => {
        const [x, y] = hillPoint(left - 34, share);
        const height = width * 0.92;
        return (
          <g key={share} transform={`translate(${(x - width).toFixed(1)} ${y.toFixed(1)})`}>
            <path d={`M0 0v${-height}h${width}v${height}z`} className="fill-raised" />
            <path
              d={`M${-width * 0.06} ${-height}L${width / 2} ${-height * 1.42}L${width * 1.06} ${-height}z`}
              className="fill-line"
            />
            <path
              d={`M${width * 0.58} ${-height * 0.72}h${width * 0.24}v${height * 0.28}h${-width * 0.24}z`}
              className="fill-lamp-hot/90"
            />
          </g>
        );
      })}
      <path d={hill(left, right)} className="fill-muted" />
      <path d={hill(right, curb)} className="fill-ink" />
      <path
        d={[0.15, 0.29, 0.41, 0.51, 0.59, 0.66]
          .map((share) => `M${up(left, share)}L${up(right, share)}`)
          .join("")}
        className="stroke-control"
        strokeWidth={3}
      />
      <path
        d={`M${up(left, 0)}L${up(right, 0)}`}
        className="stroke-raised"
        strokeWidth={6}
        strokeLinecap="round"
      />
    </Street>
  );
}

const VIEWS: Record<
  BarrierType,
  { readonly Scene: () => ReactNode; readonly focus: readonly [number, number, number, number] }
> = {
  missing_curb_ramp: { Scene: MissingRamp, focus: [104, 252, 192, 68] },
  surface_problem: { Scene: BrokenSurface, focus: [92, 272, 200, 96] },
  obstruction: { Scene: Obstruction, focus: [96, 168, 164, 174] },
  no_sidewalk: { Scene: NoSidewalk, focus: [86, 228, 206, 84] },
  steep_slope: { Scene: SteepSlope, focus: [96, 112, 200, 222] },
};
const FOCUS_ARM = 22;

/**
 * The view through the camera, with the barrier in focus when `isFocused`. Kept between renders:
 * the report form shows ten of these and renders on every letter typed.
 */
export const BarrierView = memo(function BarrierView({
  type,
  isFocused = false,
  className = "",
}: {
  readonly type: BarrierType;
  readonly isFocused?: boolean;
  readonly className?: string;
}) {
  const { Scene, focus } = VIEWS[type];
  const [x, y, width, height] = focus;
  const arm = FOCUS_ARM;
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 400 400"
      preserveAspectRatio="xMidYMid slice"
      className={`af-sky block ${type === "steep_slope" ? "[--horizon:26%]" : ""} ${className}`}
    >
      <g transform={type === "steep_slope" ? "translate(0 -44)" : undefined}>
        <Roofs />
      </g>
      <Scene />
      {type === "steep_slope" || type === "missing_curb_ramp" ? null : <StreetLamp />}
      {isFocused ? (
        <path
          d={`M${x} ${y + arm}v${-arm}h${arm}M${x + width - arm} ${y}h${arm}v${arm}M${x + width} ${y + height - arm}v${arm}h${-arm}M${x + arm} ${y + height}h${-arm}v${-arm}`}
          className="af-spring-in origin-center fill-none stroke-lamp [transform-box:fill-box]"
          strokeWidth={6}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ) : null}
    </svg>
  );
});
