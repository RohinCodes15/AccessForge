"use client";

import { m, useTransform, type MotionValue } from "motion/react";
import { BARRIER_TYPE_ICONS } from "@/lib/barrier-icons";
import {
  BLOCKED_AT,
  clamp,
  HOME,
  LEG_STARTS,
  LEGS,
  LIBRARY,
  PLAN,
  positionAt,
  snap,
  stageProgress,
  STORY_BARRIERS,
  turn,
} from "./block-story";

// The street plan of the scroll story. Everything that moves is moved by transform or opacity.

type Progress = { readonly progress: MotionValue<number> };

const LINE_WIDTH = 10;
/** The first stretch of a stage draws the line; the rest is for what happens at its end. */
const WALK_SHARE = 0.7;
const BLOCKS = [
  { x: -8, y: -8, width: 220, height: 118 },
  { x: 290, y: -8, width: 198, height: 118 },
  { x: -8, y: 250, width: 220, height: 118 },
  { x: 290, y: 250, width: 198, height: 118 },
] as const;
const LOTS = [
  { x: 14, y: 8, width: 78, height: 44 },
  { x: 104, y: 8, width: 82, height: 44 },
  { x: 314, y: 8, width: 58, height: 44 },
  { x: 116, y: 308, width: 70, height: 44 },
  { x: 314, y: 308, width: 70, height: 44 },
  { x: 398, y: 308, width: 66, height: 44 },
] as const;
const STRIPES_ACROSS = [222, 238, 254, 270] as const;
const STRIPES_DOWN = [122, 142, 162, 182, 202, 222] as const;

export function BlockStoryPlan({ progress }: Progress) {
  return (
    <svg
      viewBox={`0 0 ${PLAN.width} ${PLAN.height}`}
      className="mx-auto block max-h-[38vh] w-full lg:max-h-[72vh]"
    >
      <Streets />
      <BlockedRoute progress={progress} />
      {LEGS.map((_, index) => (
        <OpenLeg key={index} index={index} progress={progress} />
      ))}
      {STORY_BARRIERS.map(({ id }, index) => (
        <Barrier key={id} index={index} progress={progress} />
      ))}
      <Traveller progress={progress} />
    </svg>
  );
}

function Streets() {
  return (
    <>
      {BLOCKS.map((block) => (
        <rect key={`${block.x},${block.y}`} {...block} rx={10} fill="#c9cec5" />
      ))}
      {LOTS.map((lot) => (
        <rect key={`${lot.x},${lot.y}`} {...lot} rx={3} fill="#eef0ec" />
      ))}
      {STRIPES_ACROSS.map((x) => (
        <rect key={x} x={x} y={256} width={9} height={32} fill="#535a64" />
      ))}
      {STRIPES_DOWN.map((y) => (
        <rect key={y} x={296} y={y} width={32} height={10} fill="#535a64" />
      ))}
      <path d="M62 300l34 24v30H28v-30z" fill="#ffffff" />
      <path d="M392 52V28l34-20 34 20v24z" fill="#ffffff" />
      <path d="M404 52V34M419 52V34M434 52V34M449 52V34" stroke="#c9cec5" strokeWidth={5} />
      <g className="fill-ink font-display text-[1.125rem] font-bold" textAnchor="middle">
        <text x={HOME.x} y={344}>
          Home
        </text>
        <text x={LIBRARY.x - 2} y={128} fill="#ffffff">
          Library
        </text>
      </g>
    </>
  );
}

/** Red, and cut short by a cross where the trip ends. */
function BlockedRoute({ progress }: Progress) {
  const stop = positionAt(BLOCKED_AT);
  const drawn = useTransform(progress, (value) => clamp(stageProgress(value, 1) / WALK_SHARE));
  const cross = useTransform(progress, (value) =>
    snap((stageProgress(value, 1) - WALK_SHARE) / (1 - WALK_SHARE)),
  );
  const opacity = useTransform(progress, (value) => 1 - clamp(stageProgress(value, 3) * 3));
  return (
    <m.g style={{ opacity }}>
      <m.rect
        x={HOME.x}
        y={HOME.y - LINE_WIDTH / 2}
        width={stop.x - HOME.x}
        height={LINE_WIDTH}
        fill="#b7290f"
        style={{ scaleX: drawn, originX: 0 }}
      />
      <m.path
        d={`M${stop.x - 11} ${stop.y - 40}l22 22m0-22l-22 22`}
        stroke="#b7290f"
        strokeWidth={8}
        style={{ scale: cross }}
      />
    </m.g>
  );
}

function OpenLeg({ index, progress }: Progress & { readonly index: number }) {
  const { from, to } = LEGS[index]!;
  const start = LEG_STARTS[index]!;
  const drawn = useTransform(progress, (value) =>
    clamp((stageProgress(value, 4) - start) / (LEG_STARTS[index + 1]! - start)),
  );
  const isAcross = from.y === to.y;
  const half = LINE_WIDTH / 2;
  return (
    <m.rect
      x={Math.min(from.x, to.x) - half}
      y={Math.min(from.y, to.y) - half}
      width={Math.abs(to.x - from.x) + LINE_WIDTH}
      height={Math.abs(to.y - from.y) + LINE_WIDTH}
      fill="#0b8a4a"
      style={isAcross ? { scaleX: drawn, originX: 0 } : { scaleY: drawn, originY: 1 }}
    />
  );
}

/** A barrier pops up in the first stage and is swapped for its repair in the fourth. */
function Barrier({ index, progress }: Progress & { readonly index: number }) {
  const { type, x, y } = STORY_BARRIERS[index]!;
  const count = STORY_BARRIERS.length;
  const shown = (value: number) => snap(turn(stageProgress(value, 0), index, count));
  const fixing = (value: number) => turn(stageProgress(value, 3), index, count);
  const problem = useTransform(progress, (value) =>
    Math.max(0, shown(value) * (1 - clamp(fixing(value) * 3))),
  );
  const repair = useTransform(progress, (value) => Math.max(0, snap((fixing(value) - 0.3) / 0.7)));
  return (
    <>
      <m.g style={{ scale: repair }}>
        <rect x={x - 19} y={y - 19} width={38} height={38} rx={4} fill="#f2c230" />
        {[-10, 0, 10].flatMap((dx) =>
          [-10, 0, 10].map((dy) => (
            <circle key={`${dx},${dy}`} cx={x + dx} cy={y + dy} r={2.6} fill="#b98a0a" />
          )),
        )}
      </m.g>
      <m.g style={{ scale: problem }}>
        <circle cx={x} cy={y} r={20} fill="#b7290f" stroke="#ffffff" strokeWidth={3} />
        <g transform={`translate(${x - 12} ${y - 12})`} className="af-icon text-surface">
          {BARRIER_TYPE_ICONS[type].map((d) => (
            <path key={d} d={d} />
          ))}
        </g>
      </m.g>
    </>
  );
}

function Traveller({ progress }: Progress) {
  const position = useTransform(progress, (value) => {
    const opened = stageProgress(value, 4);
    const walked = clamp(stageProgress(value, 1) / WALK_SHARE) * BLOCKED_AT;
    return positionAt(opened > 0 ? Math.max(BLOCKED_AT, opened) : walked);
  });
  const x = useTransform(position, (point) => point.x);
  const y = useTransform(position, (point) => point.y);
  return (
    <m.g style={{ x, y }}>
      <circle r={17} fill="#ffffff" stroke="#1f2329" strokeWidth={3} />
      <g className="af-icon text-ink">
        <circle cx={-1.5} cy={-9} r={1.6} fill="#1f2329" />
        <path d="M-1.5-5.5v6.5h6l3 6" />
        <path d="M-4.5-0.5a5.4 5.4 0 1 0 7 7" />
      </g>
    </m.g>
  );
}
