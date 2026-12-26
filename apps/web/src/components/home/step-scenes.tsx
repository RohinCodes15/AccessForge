import type { CSSProperties, ReactNode } from "react";
import { dollars } from "./block-story";
import { planFor, subjectOf, type Story } from "./how-it-works";
import { boxFaces, GROUND, project, type Box } from "./iso";

// What stands under each lamp of "how it works" where the 3D street is missing or not built yet.
// Drawn in a 400 by 330 frame, ground at 300. Each picture shows what has been done so far.

type PictureProps = { readonly story: Story };

/** Delays an animation until this many seconds after the lamp strikes. */
const after = (seconds: number): CSSProperties => ({ animationDelay: `${seconds}s` });

/** A street lamp and what stands in its light. */
export function Lamp({
  number,
  children,
}: {
  readonly number: number;
  readonly children: ReactNode;
}) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 400 330"
      className="block size-full overflow-visible"
      preserveAspectRatio="xMidYMax meet"
    >
      <defs>
        <linearGradient id={`step-cone-${number}`} x1={0} x2={0} y1={0} y2={1}>
          <stop offset="0" stopColor="var(--color-lamp-hot)" stopOpacity={0.6} />
          <stop offset="1" stopColor="var(--color-lamp)" stopOpacity={0.08} />
        </linearGradient>
      </defs>
      <g className="af-strike">
        <path d="M112 44L22 300H372L150 44z" fill={`url(#step-cone-${number})`} />
        <ellipse cx={197} cy={300} rx={175} ry={11} className="fill-lamp/35" />
      </g>
      <path
        d="M42 300V62a34 34 0 0 1 34 -34h34"
        className="fill-none stroke-control"
        strokeWidth={8}
        strokeLinecap="round"
      />
      <rect x={104} y={24} width={54} height={17} rx={8.5} className="fill-control" />
      <rect x={104} y={24} width={54} height={17} rx={8.5} className="af-strike fill-lamp-hot" />
      <rect x={24} y={148} width={36} height={40} rx={8} className="fill-ink" />
      <text
        x={42}
        y={177}
        textAnchor="middle"
        className="fill-canvas font-display text-[1.625rem] font-bold"
      >
        {number}
      </text>
      {children}
      <path d="M0 302H400" className="stroke-line" strokeWidth={4} />
    </svg>
  );
}

function Photo({ report }: { readonly report: number }) {
  return (
    <image
      href={`/pictures/barrier-${subjectOf(report)}.webp`}
      x={-54}
      y={-50}
      width={108}
      height={100}
      preserveAspectRatio="xMidYMid slice"
    />
  );
}

/** A phone that lines up a photo, and a map for its pin. */
export function ReportPicture({ story: { photos, isPinned } }: PictureProps) {
  const isWaiting = photos > 0 && !isPinned;
  // The camera moves on to the next thing once the last one is on the map.
  const subject = isPinned ? photos : Math.max(0, photos - 1);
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
            <Photo report={subject} />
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
          {photos ? (
            <rect
              key={photos}
              x={-56}
              y={-82}
              width={112}
              height={104}
              className="af-flash fill-ink"
            />
          ) : null}
        </g>
      </g>
      <g transform="translate(310 212)">
        <g className="af-spring-in" style={after(0.7)}>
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
        {photos ? (
          <g transform={`translate(-7 ${isWaiting ? -42 : -1})`}>
            <g key={`${photos} ${isPinned}`} className={isWaiting ? "af-spring-in" : "af-drop"}>
              <path
                d="M0 0C-9 -17 -27 -27 -27 -47a27 27 0 0 1 54 0C27 -27 9 -17 0 0z"
                className="fill-blocked"
              />
              <circle cy={-47} r={11} className="fill-ink" />
            </g>
          </g>
        ) : null}
      </g>
    </>
  );
}

/** The next report on its clipboard, with the stamp the last one got beside it. */
export function VerifyPicture({ story: { log } }: PictureProps) {
  const isVerified = log.at(-1) === "verified";
  return (
    <>
      <g transform="translate(192 180) rotate(5)">
        <g className="af-spring-in" style={after(0.35)}>
          <rect x={-78} y={-112} width={156} height={218} rx={10} className="fill-ink" />
          <g key={log.length} transform="translate(0 -46) scale(1.16)" className="af-fade">
            <Photo report={log.length} />
          </g>
          <path
            d="M-60 34H52M-60 54H36M-60 74H8"
            className="stroke-canvas/35"
            strokeWidth={8}
            strokeLinecap="round"
          />
        </g>
      </g>
      {log.length ? (
        <g key={log.length} transform="translate(296 240) rotate(-12)">
          <g className={`af-stamp ${isVerified ? "stroke-success" : "stroke-blocked"}`}>
            <circle r={43} className="fill-canvas" strokeWidth={6} />
            <circle r={33} className="fill-none" strokeWidth={2} />
            <path
              d={isVerified ? "M-17 1L-5 13L18 -13" : "M-13 -13L13 13M13 -13L-13 13"}
              className="fill-none"
              strokeWidth={9}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </g>
        </g>
      ) : null}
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
  { x: 96, y: 134 },
  { x: 96, y: 78 },
] as const;

/** What the budget pays for on a few blocks, and the trips it opens. */
export function PlanPicture({ story: { budget } }: PictureProps) {
  const { opened, spent } = planFor(budget);
  return (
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
      <g
        transform={GROUND}
        className="fill-none"
        strokeWidth={11}
        strokeLinejoin="round"
        strokeLinecap="round"
      >
        {opened ? (
          <path d="M96 216V170H134" className="af-spring-in stroke-success" />
        ) : (
          <path d="M96 216V204" className="stroke-blocked" />
        )}
        {opened === 2 ? <path d="M96 170V40" className="af-spring-in stroke-success" /> : null}
        <Repair x={96} y={190} isPaid={opened > 0} />
        {PLAN_RAMPS.map(({ x, y }) => (
          <Repair key={y} x={x} y={y} isPaid={opened === 2} />
        ))}
      </g>
      {spent ? (
        <g transform={`translate(${project(142, 86, 70).join(" ")})`}>
          <g key={spent} className="af-spring-in">
            <rect x={-52} y={-22} width={104} height={40} rx={20} className="fill-ink" />
            <text
              y={7}
              textAnchor="middle"
              className="fill-canvas font-display text-[1.375rem] font-bold"
            >
              {dollars(spent)}
            </text>
          </g>
        </g>
      ) : null}
    </g>
  );
}

/** Hollow while it is only a barrier, and filled in once it is paid for. */
function Repair({
  x,
  y,
  isPaid,
}: {
  readonly x: number;
  readonly y: number;
  readonly isPaid: boolean;
}) {
  return (
    <rect
      key={String(isPaid)}
      x={x - 12}
      y={y - 12}
      width={24}
      height={24}
      rx={3}
      className={`af-spring-in ${isPaid ? "fill-lamp" : "fill-abyss stroke-blocked"}`}
      strokeWidth={isPaid ? 0 : 5}
    />
  );
}
