import { m, useTransform, type MotionValue } from "motion/react";
import { usePrefersReducedMotion } from "@/components/motion/use-prefers-reduced-motion";
import { BARRIER_DRAWINGS } from "@/lib/drawings";
import { LEVEL, pose, RAMP_LENGTH } from "./street-ride";

// Everything on the playable street that moves or changes: the rider, the corners, the crew.

const WHEEL_RADIUS = 22;
const DEGREES = 180 / Math.PI;

/** The near side of a street: a hard edge with a warning over it, or a new ramp. */
export function Corner({
  at,
  isFixed,
  isHit,
}: {
  readonly at: number;
  readonly isFixed: boolean;
  readonly isHit: boolean;
}) {
  const { sidewalk, road } = LEVEL;
  const slope = Math.atan2(road - sidewalk, RAMP_LENGTH) * DEGREES;
  return (
    <>
      <g transform={`translate(${at} ${road})`}>
        {/* Fills the ramp's place up to a hard edge; it sinks away when the ramp is cut. */}
        <path
          d={`M${-RAMP_LENGTH} ${sidewalk - road}H0V0z`}
          className={`fill-control transition-transform duration-500 ease-spring ${isFixed ? "scale-y-0" : ""}`}
        />
        <path
          d={`M-5 ${sidewalk - road}H0V0H-5z`}
          className={`fill-blocked transition-transform duration-300 ${isFixed ? "scale-y-0" : ""}`}
        />
      </g>
      {isFixed ? (
        <g transform={`translate(${at - 24} ${road - 6}) rotate(${slope})`}>
          <circle r={40} className="af-ring fill-none stroke-lamp" strokeWidth={5} />
          <g className="af-spring-in" style={{ animationDelay: "620ms" }}>
            <path d="M-22 -3h40v6h-40z" className="fill-lamp" />
            {[-16, -8, 0, 8].map((dome) => (
              <circle key={dome} cx={dome + 2} cy={-3} r={2.6} className="fill-lamp-hot" />
            ))}
          </g>
        </g>
      ) : null}
      <g transform={`translate(${at + 8} ${sidewalk})`}>
        <g key={String(isFixed)} className={isFixed ? "af-pop-off" : "af-drop"}>
          <g className={isHit ? "af-shake" : undefined}>
            <path d="M0 12v-140" className="stroke-blocked" strokeWidth={5} />
            <circle cy={-160} r={42} className="fill-blocked/20" />
            <circle cy={-160} r={32} className="fill-abyss stroke-blocked" strokeWidth={4.5} />
            <g transform="translate(-19 -179) scale(1.6)" className="af-icon text-blocked">
              {BARRIER_DRAWINGS.missing_curb_ramp.lines.map((d) => (
                <path key={d} d={d} />
              ))}
            </g>
          </g>
        </g>
      </g>
    </>
  );
}

export function Rider({
  x,
  bump,
  fixed,
}: {
  readonly x: MotionValue<number>;
  readonly bump: MotionValue<number>;
  readonly fixed: number;
}) {
  const at = useTransform(() => x.get() + bump.get() * 7);
  const y = useTransform(() => pose(at.get(), fixed).y);
  // A stopped front wheel lifts the back one a little.
  const rotate = useTransform(() => pose(at.get(), fixed).tilt + bump.get() * 5);
  const spin = useTransform(() => (at.get() / WHEEL_RADIUS) * DEGREES);
  const push = useTransform(() => Math.sin(at.get() / 26) * 20);
  return (
    <m.g data-rider="" style={{ x: at, y, rotate, originX: 0, originY: 1 }}>
      <ellipse cx={14} cy={1} rx={34} ry={4} className="fill-abyss/60" />
      {/* The person, seated. */}
      <path
        d="M-8 -42L-5 -80Q-4 -90 6 -88Q15 -86 14 -74L12 -52H32L42 -18"
        className="fill-none stroke-ink"
        strokeWidth={13}
        strokeLinejoin="round"
        strokeLinecap="round"
      />
      <path d="M40 -14h14" className="stroke-lamp" strokeWidth={8} strokeLinecap="round" />
      <circle cx={8} cy={-106} r={12.5} className="fill-[#c08a6a]" />
      <path d="M-5 -104a13 13 0 0 1 25 -8q-9 1 -13 -1q-3 8 -12 9z" className="fill-on-lamp" />
      {/* The chair. */}
      <path
        d="M-19 -78l5 40h42l14 28h12"
        className="fill-none stroke-lamp"
        strokeWidth={5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle
        cx={WHEEL_RADIUS + 14}
        cy={-7}
        r={7}
        className="fill-canvas stroke-ink"
        strokeWidth={3}
      />
      <g transform={`translate(0 ${-WHEEL_RADIUS})`}>
        <circle r={WHEEL_RADIUS} className="fill-canvas/60 stroke-ink" strokeWidth={4} />
        <m.g style={{ rotate: spin, originX: 0.5, originY: 0.5 }} className="stroke-muted">
          <path d="M-20 0h40M0 -20v40M-14 -14l28 28M14 -14l-28 28" strokeWidth={1.6} />
        </m.g>
        <circle r={3.5} className="fill-ink" />
      </g>
      <g transform="translate(4 -78)">
        <m.path
          d="M0 0L-2 24L10 42"
          className="fill-none stroke-muted"
          strokeWidth={9}
          strokeLinecap="round"
          strokeLinejoin="round"
          style={{ rotate: push, originX: 0.2, originY: 0 }}
        />
      </g>
    </m.g>
  );
}

/** The repair crew drives up to the corner, stops while the ramp is cut, and drives off. */
export function Truck({ corner }: { readonly corner: number }) {
  if (usePrefersReducedMotion()) return null;
  const STOPS_AT = corner - 100;
  return (
    <m.g
      initial={{ x: STOPS_AT + 900 }}
      animate={{ x: [STOPS_AT + 900, STOPS_AT, STOPS_AT, STOPS_AT - 1200] }}
      transition={{ duration: 3, times: [0, 0.2, 0.4, 1], ease: ["easeOut", "linear", "easeIn"] }}
    >
      <g transform={`translate(0 ${LEVEL.road + 40})`}>
        <ellipse cx={62} cy={0} rx={78} ry={6} className="fill-abyss" />
        <path d="M44 -16v-34q0 -8 -8 -8H18q-6 0 -9 5L-4 -34q-3 4 -3 8v10z" className="fill-lamp" />
        <path d="M34 -50H20q-3 0 -5 3L6 -34h28z" className="fill-canvas" />
        <path d="M48 -16v-24h88v24z" className="fill-lamp-hot" />
        <path d="M56 -40l66 0 0 -17z" className="fill-ink" />
        <path d="M-7 -18h143v7H-7z" className="fill-on-lamp" />
        <rect x={20} y={-65} width={13} height={7} rx={3} className="af-strike fill-blocked" />
        {[14, 112].map((wheel) => (
          <g key={wheel} transform={`translate(${wheel} -10)`}>
            <circle r={12} className="fill-canvas stroke-ink" strokeWidth={3} />
            <circle r={4} className="fill-ink" />
          </g>
        ))}
      </g>
    </m.g>
  );
}
