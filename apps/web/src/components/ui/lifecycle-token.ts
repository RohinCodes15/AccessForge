/** Pure stage-clamping and 3D token positioning logic for the verification strip. */

import type { VerificationState } from "@/lib/barriers";

export const TOKEN_MOVE_DURATION_MS = 400;
export const TOKEN_MOVE_DURATION_S = TOKEN_MOVE_DURATION_MS / 1000;

/** Ordered stages on the verification strip. Rejected reports stay at index 0 and never advance. */
export const LIFECYCLE_STEPS = [
  "unverified",
  "confirmed",
  "repair_planned",
  "repair_completed",
  "resolved",
] as const satisfies readonly VerificationState[];

/**
 * Resolve the record's stored stage to a step index on the strip.
 * Returns -1 when no record is active (overview mode), or 0 for rejected/unknown so the token
 * never advances beyond what is stored.
 */
export function resolveStoredStageIndex(current?: VerificationState | "unknown"): number {
  if (current === undefined) return -1;
  if (current === "rejected" || current === "unknown") return 0;
  const index = LIFECYCLE_STEPS.indexOf(current);
  return index >= 0 ? index : 0;
}

/** Clamp any user-inspected index so the 3D token can never move beyond the stored stage. */
export function clampStageIndex(candidate: number, storedIndex: number): number {
  if (storedIndex < 0) return -1;
  return Math.max(0, Math.min(storedIndex, candidate));
}

/** Center percentage along a horizontal N-step strip for the given step index. */
export function tokenTrackPercent(index: number, totalSteps = LIFECYCLE_STEPS.length): number {
  const clamped = Math.max(0, Math.min(totalSteps - 1, index));
  return ((clamped + 0.5) / totalSteps) * 100;
}
