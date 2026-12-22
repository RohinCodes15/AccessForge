import type { CSSProperties } from "react";
import { BARRIER_DRAWINGS } from "@/lib/drawings";
import { dollars, UNIT_COSTS } from "./block-story";
import { boxFaces, GROUND, project, type Box } from "./iso";

// What stands under each lamp of "how it works". Drawn in a 400 by 330 frame, ground at 300.

/** Delays an animation until this many seconds after the step's lamp strikes. */
export type After = (seconds: number) => CSSProperties;
type SceneProps = { readonly after: After };

/** The same photo, in the phone and on the report: a corner whose curb has no ramp. */
function CornerPhoto() {
  return (
    <>
      <rect x={-54} y={-50} width={108} height={100} className="fill-abyss" />
      <path d="M-54 -50H54V-6L-54 14z" className="fill-control" />
      <path
        d="M-20 -50L-34 10M22 -50L16 1M-54 -22L54 -34"
        className="stroke-line"
        strokeWidth={2}
      />
      <path d="M-54 14L54 -6V6L-54 27z" className="fill-ink" />
      <path
        d="M-44 38l16 -3 5 15h-18zM-14 32l16 -3 6 21H-9zM16 26l16 -3 9 27H23z"
        className="fill-ink/60"
      />
    </>
  );
}

/** A phone lines up a photo; the barrier lands on the map. */
export function PhotoScene({ after }: SceneProps) {
  return (
    <>
      <g transform="translate(178 172) rotate(-7)">
        <g className="af-spring-in" style={after(0.35)}>
          <rect
            x={-66}
            y={-118}
            width={132}
            height={236}
            rx={22}
            className="fill-canvas stroke-ink"
            strokeWidth={5}
          />
          <g transform="translate(0 -30) scale(1.04)">
            <CornerPhoto />
          </g>
          <path
            d="M-40 -56v-14h14M26 -70h14v14M40 -6V8H26M-26 8h-14V-6"
            className="af-spring-in fill-none stroke-lamp"
            strokeWidth={5}
            strokeLinecap="round"
            strokeLinejoin="round"
            style={after(0.75)}
          />
          <circle cy={74} r={20} className="fill-none stroke-ink" strokeWidth={4} />
          <circle cy={74} r={13} className="fill-ink" />
          <rect
            x={-56}
            y={-82}
            width={112}
            height={104}
            className="af-flash fill-ink"
            style={after(1.05)}
          />
        </g>
      </g>
      <g transform="translate(310 212)">
        <g className="af-spring-in" style={after(1.15)}>
          <rect
            x={-58}
            y={-44}
            width={116}
            height={88}
            rx={14}
            className="fill-surface stroke-line"
            strokeWidth={3}
          />
          <path d="M-56 12L56 -14M-22 -42L8 42" className="stroke-control" strokeWidth={9} />
        </g>
        <g transform="translate(-7 -1)">
          <g className="af-drop" style={after(1.45)}>
            <path
              d="M0 0C-9 -17 -27 -27 -27 -47a27 27 0 0 1 54 0C27 -27 9 -17 0 0z"
              className="fill-blocked"
            />
            <g transform="translate(-13 -60) scale(1.08)" className="af-icon text-on-lamp">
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

/** A reviewer goes over the report, then stamps it. */
export function StampScene({ after }: SceneProps) {
  return (
    <>
      <g transform="translate(192 180) rotate(5)">
        <g className="af-spring-in" style={after(0.35)}>
          <rect x={-78} y={-112} width={156} height={218} rx={10} className="fill-ink" />
          <g transform="translate(0 -46) scale(1.16)">
            <CornerPhoto />
          </g>
          <path
            d="M-60 34H52M-60 54H36M-60 74H8"
            className="stroke-canvas/35"
            strokeWidth={8}
            strokeLinecap="round"
          />
        </g>
      </g>
      <g transform="translate(250 252) rotate(-12)">
        <circle
          r={52}
          className="af-ring fill-none stroke-success"
          strokeWidth={5}
          style={after(2)}
        />
        <g className="af-stamp" style={after(1.85)}>
          <circle r={43} className="fill-success-soft stroke-success" strokeWidth={6} />
          <circle r={33} className="fill-none stroke-success" strokeWidth={2} />
          <path
            d="M-17 1L-5 13L18 -13"
            className="fill-none stroke-success"
            strokeWidth={9}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </g>
      </g>
      <g transform="translate(150 120)">
        <g className="af-inspect" style={after(0.8)}>
          <path d="M28 28L58 60" className="stroke-lamp" strokeWidth={14} strokeLinecap="round" />
          <circle r={37} className="fill-lamp-hot/20 stroke-lamp" strokeWidth={8} />
        </g>
      </g>
    </>
  );
}

const PLAN_BLOCKS: readonly Box[] = [
  { x: 0, y: 0, width: 84, depth: 74, height: 62 },
  { x: 134, y: 0, width: 80, depth: 74, height: 40 },
  { x: 0, y: 128, width: 84, depth: 82, height: 34 },
  { x: 134, y: 128, width: 80, depth: 82, height: 14 },
];
const PLAN_RAMPS = [
  { x: 96, y: 134, at: 1 },
  { x: 142, y: 86, at: 1.35 },
] as const;

/** A budget pays for two ramps, and one route opens through both. */
export function PlanScene({ after }: SceneProps) {
  return (
    <>
      <g transform="translate(222 142) scale(0.74)">
        <g className="af-spring-in" style={after(0.35)}>
          <g transform={GROUND}>
            <rect
              x={-14}
              y={-14}
              width={244}
              height={240}
              rx={16}
              className="fill-abyss stroke-control"
              strokeWidth={4}
            />
          </g>
          {PLAN_BLOCKS.map((box) => {
            const { roof, left, right } = boxFaces(box);
            return (
              <g key={`${box.x},${box.y}`}>
                <path d={left} className="fill-raised" />
                <path d={right} className="fill-surface" />
                <path d={roof} className="fill-line" />
              </g>
            );
          })}
        </g>
        <g transform={GROUND}>
          <path
            d="M96 216V86H226"
            className="af-spring-in fill-none stroke-success"
            strokeWidth={11}
            strokeLinejoin="round"
            strokeLinecap="round"
            style={after(1.85)}
          />
          {PLAN_RAMPS.map(({ x, y, at }) => (
            <g key={x} transform={`translate(${x} ${y})`}>
              <circle
                r={26}
                className="af-ring fill-none stroke-lamp"
                strokeWidth={5}
                style={after(at + 0.15)}
              />
              <rect
                x={-13}
                y={-13}
                width={26}
                height={26}
                rx={3}
                className="af-spring-in fill-lamp"
                style={after(at)}
              />
            </g>
          ))}
        </g>
        <g transform={`translate(${project(142, 86, 70).join(" ")})`}>
          <g className="af-spring-in" style={after(1.6)}>
            <rect x={-52} y={-22} width={104} height={40} rx={20} className="fill-ink" />
            <text
              y={7}
              textAnchor="middle"
              className="fill-canvas font-display text-[1.375rem] font-bold"
            >
              {dollars(2 * UNIT_COSTS.curb_ramp)}
            </text>
          </g>
        </g>
      </g>
    </>
  );
}
