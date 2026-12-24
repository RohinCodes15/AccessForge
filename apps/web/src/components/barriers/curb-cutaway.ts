/** Pure 3D camera angle helpers and timing constants for the illustrative curb cutaway. */

import type { BarrierType } from "@/lib/barriers";

export const CURB_CUTAWAY_ENTRANCE_MS = 300;
export const CURB_CUTAWAY_ENTRANCE_S = CURB_CUTAWAY_ENTRANCE_MS / 1000;

export const DEFAULT_YAW_DEG = -32;
export const DEFAULT_PITCH_DEG = -22;
export const MIN_PITCH_DEG = -55;
export const MAX_PITCH_DEG = -5;
export const ROTATE_STEP_DEG = 24;
export const PITCH_STEP_DEG = 10;
export const DRAG_DEG_PER_PX = 0.6;

export type CutawayAngles = {
  readonly yaw: number;
  readonly pitch: number;
};

export const DEFAULT_CUTAWAY_ANGLES: CutawayAngles = {
  yaw: DEFAULT_YAW_DEG,
  pitch: DEFAULT_PITCH_DEG,
};

export const CUTAWAY_CAPTIONS: Readonly<Record<BarrierType, string>> = {
  missing_curb_ramp: "Illustrative cutaway of a vertical curb edge without a ramp.",
  surface_problem: "Illustrative cutaway of an uneven or buckled sidewalk slab.",
  obstruction: "Illustrative cutaway of a fixed object narrowing the walking path.",
  no_sidewalk: "Illustrative cutaway of a sidewalk ending at an unpaved verge.",
  steep_slope: "Illustrative cutaway of a steep sidewalk or ramp grade.",
};

export function clampPitch(pitch: number): number {
  return Math.max(MIN_PITCH_DEG, Math.min(MAX_PITCH_DEG, Math.round(pitch)));
}

export function normalizeYaw(yaw: number): number {
  const wrapped = ((Math.round(yaw) + 180) % 360 + 360) % 360 - 180;
  return wrapped === -180 ? 180 : wrapped;
}

export function rotateCutaway(
  angles: CutawayAngles,
  deltaYaw: number,
  deltaPitch = 0,
): CutawayAngles {
  return {
    yaw: normalizeYaw(angles.yaw + deltaYaw),
    pitch: clampPitch(angles.pitch + deltaPitch),
  };
}

export function applyDragDelta(
  origin: CutawayAngles,
  deltaX: number,
  deltaY: number,
): CutawayAngles {
  return rotateCutaway(origin, deltaX * DRAG_DEG_PER_PX, -deltaY * DRAG_DEG_PER_PX);
}

export function isDefaultAngles(angles: CutawayAngles): boolean {
  return angles.yaw === DEFAULT_YAW_DEG && angles.pitch === DEFAULT_PITCH_DEG;
}

export function formatCutawayTransform(angles: CutawayAngles): string {
  return `rotateX(${angles.pitch}deg) rotateY(${angles.yaw}deg)`;
}
