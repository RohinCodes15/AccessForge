import type { ReportSummary } from "@/lib/reports-api";

// The steps a report goes through, as the pilot page counts them. Rejected reports are part of
// the total and have their own row in the table by status.

export type ReportGroup = "verified" | "pending" | "underway" | "resolved";

export const REPORT_GROUPS = [
  {
    id: "verified",
    label: "Verified",
    note: "Confirmed by a signed-in reviewer.",
    windowClass: "fill-lamp-hot",
  },
  {
    id: "pending",
    label: "Unverified",
    note: "Not yet checked. Treat as unconfirmed.",
    windowClass: "fill-lamp/20 stroke-lamp/70 [stroke-dasharray:3_3]",
  },
  {
    id: "underway",
    label: "Repair underway",
    note: "Repair planned, or done but not yet rechecked.",
    windowClass: "fill-ink",
  },
  {
    id: "resolved",
    label: "Resolved",
    note: "Repair rechecked on site by a reviewer.",
    windowClass: "fill-success",
  },
] as const satisfies readonly {
  readonly id: ReportGroup;
  readonly label: string;
  readonly note: string;
  /** How its windows look, in the house and beside its number. */
  readonly windowClass: string;
}[];

export function groupCounts({ by_state }: ReportSummary): Readonly<Record<ReportGroup, number>> {
  return {
    verified: by_state.confirmed ?? 0,
    pending: by_state.unverified ?? 0,
    underway: (by_state.repair_planned ?? 0) + (by_state.repair_completed ?? 0),
    resolved: by_state.resolved ?? 0,
  };
}
