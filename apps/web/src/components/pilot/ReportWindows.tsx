import type { CSSProperties } from "react";
import { seededRandom } from "@/lib/random";
import { REPORT_GROUPS, type ReportGroup } from "./report-groups";

const COLUMNS = 9;
const FLOORS = 8;
const WINDOWS = COLUMNS * FLOORS;
const SEED = 11;
/** Every window once, in an order that looks like people coming home. */
const ARRIVALS = (() => {
  const random = seededRandom(SEED);
  return Array.from({ length: WINDOWS }, (_, index) => ({ index, at: random() }))
    .sort((a, b) => a.at - b.at)
    .map(({ index }) => index);
})();
/** The last of them does not keep anyone waiting. */
const LONGEST_WAIT = 24;
const CELL = { width: 30, height: 38 } as const;
const HOUSE = { x: 34, y: 58, width: 292, height: 372 } as const;

/** How many reports one window stands for. */
export const reportsPerWindow = (total: number) => Math.max(1, Math.ceil(total / WINDOWS));

/** The group behind each window that is somebody's report, scattered over the house. */
function occupants(counts: Readonly<Record<ReportGroup, number>>, perWindow: number) {
  const groups = REPORT_GROUPS.flatMap(({ id }) =>
    Array.from({ length: Math.ceil(counts[id] / perWindow) }, () => id),
  );
  return new Map(groups.slice(0, WINDOWS).map((group, index) => [ARRIVALS[index], group]));
}

/**
 * An apartment house where every window is a report: lit once a reviewer has confirmed it.
 * Decorative: the list beside it has the same numbers. `active` picks out one group.
 */
export function ReportWindows({
  counts,
  total,
  active,
}: {
  readonly counts: Readonly<Record<ReportGroup, number>>;
  readonly total: number;
  readonly active: ReportGroup | null;
}) {
  const home = occupants(counts, reportsPerWindow(total));
  const fills = new Map(REPORT_GROUPS.map(({ id, windowClass }) => [id, windowClass]));
  return (
    <svg aria-hidden="true" viewBox="0 0 360 470" className="mx-auto h-auto w-full max-w-md">
      <circle cx={180} cy={236} r={180} className="fill-lamp/6" />
      <path d="M52 58V34h60v24M236 58V22h54v36" className="fill-line" />
      <rect {...HOUSE} className="fill-raised" />
      <path d="M24 60V50h312v10z" className="fill-line" />
      {Array.from({ length: WINDOWS }, (_, index) => {
        const group = home.get(index);
        const isDimmed = active !== null && group !== active;
        return (
          <g
            key={index}
            transform={`translate(${49 + (index % COLUMNS) * CELL.width} ${74 + Math.floor(index / COLUMNS) * CELL.height})`}
          >
            <rect width={20} height={25} rx={2} className="fill-abyss/70" />
            {group ? (
              <g
                className={`transition-opacity duration-300 ${isDimmed ? "opacity-15" : "opacity-100"}`}
              >
                <rect
                  width={20}
                  height={25}
                  rx={2}
                  className={`af-strike ${fills.get(group)}`}
                  style={
                    { "--i": Math.min(ARRIVALS.indexOf(index), LONGEST_WAIT) } as CSSProperties
                  }
                />
              </g>
            ) : null}
          </g>
        );
      })}
      <path d="M156 430v-40h48v40z" className="fill-abyss" />
      <path d="M148 390h64v-8h-64z" className="fill-line" />
      <path d="M0 430h360v6H0z" className="fill-control" />
      <path d="M0 436h360v34H0z" className="fill-abyss" />
      <path d="M14 454h332" className="stroke-line" strokeWidth={4} strokeDasharray="30 22" />
    </svg>
  );
}
