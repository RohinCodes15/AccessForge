import type { CSSProperties } from "react";
import { REPORT_GROUPS } from "./report-groups";
import type { Occupant } from "./report-windows";

const COLUMNS = 9;
/** The last of them does not keep anyone waiting. */
const LONGEST_WAIT = 24;
const CELL = { width: 30, height: 38 } as const;
const FILLS = new Map(REPORT_GROUPS.map(({ id, windowClass }) => [id, windowClass]));

/**
 * The flat apartment house, where 3D is not available. It is rendered by
 * scripts/render-pictures.mjs with its dark windows where this lights them.
 */
export function ReportWindows({ occupants }: { readonly occupants: readonly Occupant[] }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 360 470" className="mx-auto h-full w-auto max-w-full">
      <circle cx={180} cy={236} r={180} className="fill-lamp/6" />
      <image href="/pictures/report-house.webp" width={360} height={470} />
      {occupants.map(({ window, group }, order) => (
        <g
          key={window}
          transform={`translate(${49 + (window % COLUMNS) * CELL.width} ${74 + Math.floor(window / COLUMNS) * CELL.height})`}
        >
          <rect
            width={20}
            height={25}
            rx={2}
            className={`af-strike ${FILLS.get(group)}`}
            style={{ "--i": Math.min(order, LONGEST_WAIT) } as CSSProperties}
          />
          <path d="M10 0v25M0 12.5h20" className="stroke-well/50" strokeWidth={1.5} />
        </g>
      ))}
    </svg>
  );
}
