// The numbers and geometry behind the scroll story: one street corner, three barriers, one trip.

export const PLAN = { width: 480, height: 360 } as const;
export const STAGE_COUNT = 5;

/** Typical US unit costs from data/costs/repair_costs.json; a test keeps the two in step. */
export const UNIT_COSTS = { curb_ramp: 4436, trip_hazard_fix: 99 } as const;

export const HOME = { x: 62, y: 272 } as const;
export const LIBRARY = { x: 424, y: 88 } as const;

export const STORY_BARRIERS = [
  { id: "ramp-west", type: "missing_curb_ramp", x: 212, y: 272, cost: UNIT_COSTS.curb_ramp },
  { id: "ramp-east", type: "missing_curb_ramp", x: 312, y: 250, cost: UNIT_COSTS.curb_ramp },
  { id: "slab", type: "surface_problem", x: 366, y: 88, cost: UNIT_COSTS.trip_hazard_fix },
] as const;

export const STORY_COST = STORY_BARRIERS.reduce((sum, { cost }) => sum + cost, 0);

/** The trip as straight legs, so each can be drawn by scaling a bar from its starting end. */
export const LEGS = [
  { from: HOME, to: { x: 312, y: 272 } },
  { from: { x: 312, y: 272 }, to: { x: 312, y: 88 } },
  { from: { x: 312, y: 88 }, to: LIBRARY },
] as const;
const lengths = LEGS.map(({ from, to }) => Math.abs(to.x - from.x) + Math.abs(to.y - from.y));
const TOTAL = lengths.reduce((sum, length) => sum + length, 0);
/** How far along the trip (0 to 1) each leg starts, ending with 1. */
export const LEG_STARTS = lengths.reduce<readonly number[]>(
  (starts, length) => [...starts, starts[starts.length - 1]! + length / TOTAL],
  [0],
);
export const BLOCKED_AT = (STORY_BARRIERS[0].x - 38 - HOME.x) / TOTAL;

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
