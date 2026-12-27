import { seededRandom } from "@/lib/random";
import { REPORT_GROUPS, type ReportGroup } from "./report-groups";

// Which windows of the pilot page's apartment house stand for a report. The 3D house and the flat
// one have the same number of windows, so the same reports live in both.

export const WINDOW_COUNT = 72;
const SEED = 11;
/** Every window once, in an order that looks like people coming home. */
const ARRIVALS = (() => {
  const random = seededRandom(SEED);
  return Array.from({ length: WINDOW_COUNT }, (_, index) => ({ index, at: random() }))
    .sort((a, b) => a.at - b.at)
    .map(({ index }) => index);
})();

export type Occupant = {
  readonly window: number;
  readonly group: ReportGroup;
};

/** How many reports one window stands for. */
export const reportsPerWindow = (total: number) => Math.max(1, Math.ceil(total / WINDOW_COUNT));

/** The windows that are somebody's report, scattered over the house, in the order they come on. */
export function occupantsOf(
  counts: Readonly<Record<ReportGroup, number>>,
  total: number,
): readonly Occupant[] {
  const perWindow = reportsPerWindow(total);
  return REPORT_GROUPS.flatMap(({ id }) =>
    Array.from({ length: Math.ceil(counts[id] / perWindow) }, () => id),
  )
    .slice(0, WINDOW_COUNT)
    .map((group, index) => ({ window: ARRIVALS[index]!, group }));
}

/** What the house shows, in words. */
export function windowsCaption(total: number): string {
  if (total === 0) return "Every window is waiting for a report.";
  const perWindow = reportsPerWindow(total);
  return perWindow === 1
    ? "Every lit or outlined window is one report."
    : `Every lit or outlined window is up to ${perWindow} reports.`;
}
