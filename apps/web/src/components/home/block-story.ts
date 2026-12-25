// The numbers and geometry behind the scroll story: one street corner, three barriers, one trip.

import { seededRandom } from "@/lib/random";
import { panePath, panes, type Box, type Pane } from "./iso";

export const STAGE_COUNT = 6;

/** Typical US unit costs from data/costs/repair_costs.json; a test keeps the two in step. */
export const UNIT_COSTS = { curb_ramp: 4436, trip_hazard_fix: 99 } as const;

/** The middle of the sidewalk along each street, and the two streets between the blocks. */
export const STREET = {
  alongX: { from: 172, to: 262 },
  alongY: { from: 200, to: 292 },
} as const;
export const HOME = { x: 180, y: 398 } as const;
const CORNER = { x: 180, y: 150 } as const;
export const LIBRARY = { x: 440, y: 150 } as const;

export const STORY_BARRIERS = [
  { id: "ramp-near", type: "missing_curb_ramp", x: 180, y: 268, cost: UNIT_COSTS.curb_ramp },
  { id: "ramp-far", type: "missing_curb_ramp", x: 298, y: 150, cost: UNIT_COSTS.curb_ramp },
  { id: "slab", type: "surface_problem", x: 372, y: 150, cost: UNIT_COSTS.trip_hazard_fix },
] as const;

export const STORY_COST = STORY_BARRIERS.reduce((sum, { cost }) => sum + cost, 0);

/** The trip as straight legs, so each can be drawn by scaling a bar from its starting end. */
export const LEGS = [
  { from: HOME, to: CORNER },
  { from: CORNER, to: LIBRARY },
] as const;
const lengths = LEGS.map(({ from, to }) => Math.abs(to.x - from.x) + Math.abs(to.y - from.y));
const TOTAL = lengths.reduce((sum, length) => sum + length, 0);
/** How far along the trip (0 to 1) each leg starts, ending with 1. */
export const LEG_STARTS = lengths.reduce<readonly number[]>(
  (starts, length) => [...starts, starts[starts.length - 1]! + length / TOTAL],
  [0],
);
/** The trip ends this far short of the first missing ramp. */
const STOPS_SHORT = 34;
export const BLOCKED_AT = (HOME.y - STORY_BARRIERS[0].y - STOPS_SHORT) / TOTAL;

/** Homes on the corner, furthest from the reader first. */
export const HOMES: readonly Box[] = [
  { x: 56, y: -52, width: 102, depth: 78, height: 150 },
  { x: -40, y: 42, width: 84, depth: 88, height: 84 },
  { x: 66, y: 54, width: 92, depth: 76, height: 118 },
  { x: 318, y: -34, width: 66, depth: 88, height: 104 },
  { x: -34, y: 292, width: 56, depth: 92, height: 62 },
  { x: 36, y: 288, width: 112, depth: 60, height: 100 },
];

/** Made up for this picture, and said to be so: one lit window for each person. */
export const STORY_PEOPLE = 48;
const PEOPLE_PER_TURN = 3;
const WINDOW_SEED = 20;

/** The windows that light up in the last stage, one for each person, scattered over the corner. */
export const LIT_PANES: readonly { readonly home: number; readonly pane: Pane }[] = (() => {
  const random = seededRandom(WINDOW_SEED);
  return HOMES.flatMap((box, home) => panes(box).map((pane) => ({ home, pane })))
    .map((lit) => ({ ...lit, order: random() }))
    .toSorted((a, b) => a.order - b.order)
    .slice(0, STORY_PEOPLE)
    .map(({ home, pane }) => ({ home, pane }));
})();

/** The same windows as paths, a few at a time. */
export const LIT_WINDOWS: readonly string[] = Array.from(
  { length: STORY_PEOPLE / PEOPLE_PER_TURN },
  (_, turnIndex) =>
    LIT_PANES.slice(turnIndex * PEOPLE_PER_TURN, (turnIndex + 1) * PEOPLE_PER_TURN)
      .map(({ home, pane }) => panePath(HOMES[home]!, pane))
      .join(""),
);

export const clamp = (value: number) => Math.min(1, Math.max(0, value));

/** How far one stage has played, from the whole story's progress. Each ends before the next. */
export function stageProgress(progress: number, stage: number): number {
  const PLAYED_BY = 0.72;
  return clamp((progress * STAGE_COUNT - stage) / PLAYED_BY);
}

/** Overshoots a little and settles, for things that pop or snap into place. */
export function snap(t: number): number {
  const shifted = clamp(t) - 1;
  return 1 + 2.7 * shifted ** 3 + 1.7 * shifted ** 2;
}

/** Falls, lands and bounces once: 1 in the air, 0 on the ground. */
export function drop(t: number): number {
  const LANDS_AT = 0.55;
  const BOUNCE = 0.22;
  const at = clamp(t);
  if (at < LANDS_AT) return 1 - (at / LANDS_AT) ** 2;
  return BOUNCE * Math.sin(((at - LANDS_AT) / (1 - LANDS_AT)) * Math.PI) * (1 - at + LANDS_AT);
}

/** The part of a stage given to its nth item, so items follow one another. */
export function turn(progress: number, index: number, count: number): number {
  return clamp(progress * count - index);
}

/** Where the traveller is after covering this share of the trip. */
export function positionAt(share: number): { readonly x: number; readonly y: number } {
  const covered = clamp(share);
  const index = Math.max(
    0,
    LEG_STARTS.findLastIndex((start) => start < covered),
  );
  const leg = LEGS[Math.min(index, LEGS.length - 1)]!;
  const start = LEG_STARTS[index]!;
  const part = clamp((covered - start) / ((LEG_STARTS[index + 1] ?? 1) - start || 1));
  return {
    x: leg.from.x + (leg.to.x - leg.from.x) * part,
    y: leg.from.y + (leg.to.y - leg.from.y) * part,
  };
}

export const dollars = (value: number) => `$${Math.round(value).toLocaleString("en-US")}`;
