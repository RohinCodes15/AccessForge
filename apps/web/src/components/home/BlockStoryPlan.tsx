"use client";

import { m, useTransform, type MotionValue } from "motion/react";
import type { ReactNode } from "react";
import { BARRIER_DRAWINGS } from "@/lib/drawings";
import {
  BLOCKED_AT,
  clamp,
  dollars,
  drop,
  HOME,
  LEG_STARTS,
  LEGS,
  LIT_WINDOWS,
  positionAt,
  snap,
  stageProgress,
  STORY_BARRIERS,
  turn,
} from "./block-story";
import { GROUND, project } from "./iso";
import { StoryCorner } from "./StoryCorner";

// The moving part of the scroll story. Everything here moves by transform or opacity alone, and
// only as far as the reader has scrolled.

type Progress = { readonly progress: MotionValue<number> };

const LINE_WIDTH = 9;
/** The first stretch of a stage draws the line; the rest is for what happens at its end. */
const WALK_SHARE = 0.7;
const FALL_HEIGHT = 150;
/** Street lamps beside the trip: where they stand, and the share of the trip that lights them. */
const LAMPS = [
  { x: 194, y: 366, at: 0.06 },
  { x: 194, y: 290, at: 0.22 },
  { x: 154, y: 164, at: 0.46 },
  { x: 326, y: 164, at: 0.74 },
  { x: 420, y: 164, at: 0.92 },
] as const;

export function BlockStoryPlan({ progress }: Progress) {
  return (
    <svg
      viewBox="-318 -92 736 494"
      className="block size-full [mask-image:radial-gradient(farthest-side,black_80%,transparent)]"
      preserveAspectRatio="xMidYMid slice"
    >
      <StoryCorner />
      {LIT_WINDOWS.map((path, index) => (
        <LitWindows key={index} path={path} index={index} progress={progress} />
      ))}
      <g transform={GROUND}>
        {LAMPS.map((lamp) => (
          <LampLight key={`${lamp.x},${lamp.y}`} {...lamp} progress={progress} />
        ))}
        <BlockedRoute progress={progress} />
        {LEGS.map((_, index) => (
          <OpenLeg key={index} index={index} progress={progress} />
        ))}
        {STORY_BARRIERS.map(({ id }, index) => (
          <Repair key={id} index={index} progress={progress} />
        ))}
      </g>
      {LAMPS.map((lamp) => (
        <LampPost key={`${lamp.x},${lamp.y}`} {...lamp} progress={progress} />
      ))}
      <DeadEnd progress={progress} />
      <Traveller progress={progress} />
      {STORY_BARRIERS.map(({ id }, index) => (
        <Beacon key={id} index={index} progress={progress} />
      ))}
      <radialGradient id="story-lamp">
        <stop offset="0" stopColor="#ffd27d" stopOpacity={0.85} />
        <stop offset="0.35" stopColor="#ffb93b" stopOpacity={0.38} />
        <stop offset="1" stopColor="#ffb93b" stopOpacity={0} />
      </radialGradient>
    </svg>
  );
}

function LitWindows({
  path,
  index,
  progress,
}: Progress & { readonly path: string; readonly index: number }) {
  const opacity = useTransform(progress, (value) =>
    clamp(turn(stageProgress(value, 5), index, LIT_WINDOWS.length) * 2),
  );
  return <m.path d={path} className="fill-lamp-hot" style={{ opacity }} />;
}

/** On once the open route has reached it. */
function useLampLight(progress: MotionValue<number>, at: number) {
  return useTransform(progress, (value) => clamp((stageProgress(value, 4) - at) * 14));
}

type Lamp = Progress & { readonly x: number; readonly y: number; readonly at: number };

function LampLight({ x, y, at, progress }: Lamp) {
  const opacity = useLampLight(progress, at);
  return <m.circle cx={x} cy={y} r={74} fill="url(#story-lamp)" style={{ opacity }} />;
}

function LampPost({ x, y, at, progress }: Lamp) {
  const opacity = useLampLight(progress, at);
  const [left, foot] = project(x, y);
  return (
    <g transform={`translate(${left} ${foot})`}>
      <path d="M0 0v-46h9" className="fill-none stroke-control" strokeWidth={2.5} />
      <m.g style={{ opacity }}>
        <circle cx={9} cy={-43} r={13} fill="url(#story-lamp)" />
        <path d="M4 -45h10v4H4z" className="fill-lamp-hot" />
      </m.g>
    </g>
  );
}

/** Coral, and cut short where the trip ends. */
function BlockedRoute({ progress }: Progress) {
  const stop = positionAt(BLOCKED_AT);
  const drawn = useTransform(progress, (value) => clamp(stageProgress(value, 1) / WALK_SHARE));
  const opacity = useTransform(progress, (value) => 1 - clamp(stageProgress(value, 4) * 3));
  return (
    <m.g style={{ opacity }}>
      {[LINE_WIDTH * 2.6, LINE_WIDTH].map((width, index) => (
        <m.rect
          key={width}
          x={HOME.x - width / 2}
          y={stop.y}
          width={width}
          height={HOME.y - stop.y}
          rx={width / 2}
          className="fill-blocked"
          fillOpacity={index ? 1 : 0.25}
          style={{ scaleY: drawn, originY: 1 }}
        />
      ))}
    </m.g>
  );
}

function DeadEnd({ progress }: Progress) {
  const stop = positionAt(BLOCKED_AT);
  const [x, y] = project(stop.x, stop.y);
  const scale = useTransform(progress, (value) =>
    stageProgress(value, 4) > 0
      ? 0
      : Math.max(0, snap((stageProgress(value, 1) - WALK_SHARE) / (1 - WALK_SHARE))),
  );
  return (
    <g transform={`translate(${x + 40} ${y - 4})`}>
      <m.path
        d="M-11-11L11 11M11-11L-11 11"
        className="stroke-blocked"
        strokeWidth={8}
        strokeLinecap="round"
        style={{ scale }}
      />
    </g>
  );
}

function OpenLeg({ index, progress }: Progress & { readonly index: number }) {
  const { from, to } = LEGS[index]!;
  const start = LEG_STARTS[index]!;
  const drawn = useTransform(progress, (value) =>
    clamp((stageProgress(value, 4) - start) / (LEG_STARTS[index + 1]! - start)),
  );
  const isAcross = from.y === to.y;
  return [LINE_WIDTH * 3.4, LINE_WIDTH].map((width, line) => (
    <m.rect
      key={width}
      x={Math.min(from.x, to.x) - width / 2}
      y={Math.min(from.y, to.y) - width / 2}
      width={Math.abs(to.x - from.x) + width}
      height={Math.abs(to.y - from.y) + width}
      rx={width / 2}
      className="fill-success"
      fillOpacity={line ? 1 : 0.26}
      style={isAcross ? { scaleX: drawn, originX: 0 } : { scaleY: drawn, originY: 1 }}
    />
  ));
}

/** The new ramp or slab snaps into the ground, and a ring runs out from it. */
function Repair({ index, progress }: Progress & { readonly index: number }) {
  const { x, y } = STORY_BARRIERS[index]!;
  const done = (value: number) => turn(stageProgress(value, 3), index, STORY_BARRIERS.length);
  const scale = useTransform(progress, (value) => Math.max(0, snap((done(value) - 0.3) / 0.7)));
  const ring = useTransform(progress, (value) => clamp((done(value) - 0.4) / 0.6) * 1.7 + 0.2);
  const fade = useTransform(progress, (value) => {
    const share = clamp((done(value) - 0.4) / 0.6);
    return share > 0 ? 1 - share : 0;
  });
  return (
    <>
      <m.circle
        cx={x}
        cy={y}
        r={44}
        className="fill-none stroke-lamp"
        strokeWidth={5}
        style={{ scale: ring, opacity: fade }}
      />
      <m.g style={{ scale }}>
        <rect x={x - 19} y={y - 19} width={38} height={38} rx={3} className="fill-lamp" />
        {[-11, 0, 11].flatMap((dx) =>
          [-11, 0, 11].map((dy) => (
            <circle key={`${dx},${dy}`} cx={x + dx} cy={y + dy} r={3} className="fill-on-lamp/55" />
          )),
        )}
      </m.g>
    </>
  );
}

/** A barrier's beacon drops onto the street, gets its price, and pops off once it is repaired. */
function Beacon({ index, progress }: Progress & { readonly index: number }) {
  const { type, cost, ...at } = STORY_BARRIERS[index]!;
  const count = STORY_BARRIERS.length;
  const [x, y] = project(at.x, at.y);
  const landing = (value: number) => turn(stageProgress(value, 0), index, count);
  const fixing = (value: number) => turn(stageProgress(value, 3), index, count);
  const fall = useTransform(progress, (value) => -drop(landing(value)) * FALL_HEIGHT);
  const opacity = useTransform(progress, (value) => clamp(landing(value) * 5));
  const scale = useTransform(progress, (value) => {
    const gone = fixing(value);
    return gone < 0.2 ? 1 + gone * 1.4 : Math.max(0, 1.28 * (1 - (gone - 0.2) / 0.2));
  });
  const price = useTransform(progress, (value) =>
    Math.max(0, snap(turn(stageProgress(value, 2), index, count))),
  );
  return (
    <Placed x={x} y={y}>
      <m.g style={{ y: fall, opacity }}>
        <m.g style={{ scale, originX: 0, originY: 1 }}>
          <path d="M0 0v-32" className="stroke-blocked" strokeWidth={3.5} />
          <circle cy={-50} r={27} className="fill-blocked/25" />
          <circle cy={-50} r={20} className="fill-abyss stroke-blocked" strokeWidth={3} />
          <g transform="translate(-12 -62)" className="af-icon text-blocked">
            {BARRIER_DRAWINGS[type].lines.map((d) => (
              <path key={d} d={d} />
            ))}
          </g>
          <m.g style={{ scale: price }}>
            <rect x={-33} y={-104} width={66} height={26} rx={13} className="fill-ink" />
            <text
              y={-86}
              textAnchor="middle"
              className="fill-canvas font-display text-[0.9375rem] font-bold"
            >
              {dollars(cost)}
            </text>
          </m.g>
        </m.g>
      </m.g>
    </Placed>
  );
}

function Traveller({ progress }: Progress) {
  const position = useTransform(progress, (value) => {
    const opened = stageProgress(value, 4);
    const walked = clamp(stageProgress(value, 1) / WALK_SHARE) * BLOCKED_AT;
    const { x, y } = positionAt(opened > 0 ? Math.max(BLOCKED_AT, opened) : walked);
    return project(x, y);
  });
  const x = useTransform(position, (point) => point[0]);
  const y = useTransform(position, (point) => point[1]);
  return (
    <m.g style={{ x, y }}>
      <ellipse rx={13} ry={6} className="fill-abyss/70" />
      <g transform="translate(0 -20)">
        <circle r={18} className="fill-ink" />
        <g className="af-icon text-canvas" strokeWidth={2.2}>
          <circle cx={-1.5} cy={-9} r={1.9} className="fill-canvas" />
          <path d="M-1.5-5.5v6.5h6l3 6" />
          <path d="M-4.5-0.5a5.4 5.4 0 1 0 7 7" />
        </g>
      </g>
    </m.g>
  );
}

function Placed({
  x,
  y,
  children,
}: {
  readonly x: number;
  readonly y: number;
  readonly children: ReactNode;
}) {
  return <g transform={`translate(${x} ${y})`}>{children}</g>;
}
