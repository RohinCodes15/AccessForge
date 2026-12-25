import type { VerificationState } from "@/lib/barriers";

/** The stages in order. A rejected report is not one of them: it never gets past the first. */
export const LIFECYCLE_STEPS = [
  "unverified",
  "confirmed",
  "repair_planned",
  "repair_completed",
  "resolved",
] as const satisfies readonly VerificationState[];

/** The stage a record is stored at. -1 without a record; the first for one that never advanced. */
export function storedStageIndex(current?: VerificationState | "unknown"): number {
  if (current === undefined) return -1;
  return Math.max(
    0,
    LIFECYCLE_STEPS.findIndex((step) => step === current),
  );
}
