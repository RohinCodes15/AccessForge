import { BARRIER_TYPES, VERIFICATION_STATES } from "@/lib/barriers";
import type { ReportSummary } from "@/lib/reports-api";

const NOTICE =
  "Counts of community reports submitted to AccessForge. Unverified unless marked verified. Not an official inspection or a City of Fremont record.";

export function summaryCsv(summary: ReportSummary, generatedAt: Date = new Date()): string {
  const rows = [
    ["notice", `"${NOTICE}"`],
    ["generated_at", generatedAt.toISOString()],
    ["source", "Community reports submitted to AccessForge (anonymous; no city records)"],
    ["first_report_at", summary.first_report_at ?? ""],
    ["last_report_at", summary.last_report_at ?? ""],
    ["total_reports", summary.total],
    [],
    ["group", "key", "reports"],
    ...VERIFICATION_STATES.map((state) => ["status", state, summary.by_state[state] ?? 0]),
    ...BARRIER_TYPES.map((type) => ["barrier_type", type, summary.by_type[type] ?? 0]),
  ];
  return rows.map((row) => row.join(",")).join("\n");
}
