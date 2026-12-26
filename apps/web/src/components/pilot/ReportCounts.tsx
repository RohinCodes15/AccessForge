"use client";

import { Download } from "lucide-react";
import Link from "next/link";
import { useState, type CSSProperties, type ReactNode } from "react";
import { CountUp } from "@/components/motion/CountUp";
import { BarrierIcon } from "@/components/ui/Icon";
import {
  BARRIER_TYPES,
  BARRIER_TYPE_LABELS,
  STATE_DISPLAY,
  VERIFICATION_STATES,
} from "@/lib/barriers";
import { dataUri } from "@/lib/planning-api";
import type { ReportSummary } from "@/lib/reports-api";
import { groupCounts, REPORT_GROUPS, type ReportGroup } from "./report-groups";
import { ReportWindows, reportsPerWindow } from "./ReportWindows";
import { summaryCsv } from "./summary-csv";

const PERCENT = 100;

export function ReportCounts({ summary }: { readonly summary: ReportSummary }) {
  const [active, setActive] = useState<ReportGroup | null>(null);
  const counts = groupCounts(summary);
  const perWindow = reportsPerWindow(summary.total);
  return (
    <>
      <div className="mt-8 grid items-center gap-x-16 gap-y-10 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
        <div>
          <dl>
            <div className="mb-6">
              <dt className="text-lead font-semibold">Total reports</dt>
              <dd className="af-figure mt-1 text-figure text-primary">
                <CountUp value={summary.total} />
              </dd>
              <dd className="mt-2 text-muted">Everything submitted through this site.</dd>
            </div>
            {REPORT_GROUPS.map(({ id, label, note, windowClass }) => (
              <div
                key={id}
                onPointerEnter={() => setActive(id)}
                onPointerLeave={() => setActive(null)}
                className="relative grid grid-cols-[1fr_auto] items-center gap-x-5 border-t border-line/60 py-4 pr-3 pl-14 transition-colors duration-200 hover:bg-ink/5"
              >
                <svg
                  aria-hidden="true"
                  viewBox="-2 -2 24 29"
                  className="af-night absolute top-1/2 left-3 h-8 w-auto -translate-y-1/2 rounded-md"
                >
                  <rect width={20} height={25} rx={2} className="fill-well/70" />
                  <rect width={20} height={25} rx={2} className={windowClass} />
                </svg>
                <dt className="font-display text-lead font-bold">{label}</dt>
                <dd className="af-figure row-span-2 text-h2">
                  <CountUp value={counts[id]} />
                </dd>
                <dd className="text-small text-muted">{note}</dd>
              </div>
            ))}
          </dl>
        </div>
        <figure>
          <div className="af-night rounded-panel p-5">
            <ReportWindows counts={counts} total={summary.total} active={active} />
          </div>
          <figcaption className="mt-4 text-center text-small text-muted">
            {summary.total === 0
              ? "Every window is waiting for a report."
              : perWindow === 1
                ? "Every lit or outlined window is one report."
                : `Every lit or outlined window is up to ${perWindow} reports.`}
          </figcaption>
        </figure>
      </div>
      {summary.total === 0 ? (
        <div className="af-card mt-10 flex flex-wrap items-center justify-between gap-5 p-6 sm:px-8">
          <p className="af-h3">No reports have been submitted yet.</p>
          <Link href="/report" className="af-button-primary">
            Report the first barrier
          </Link>
        </div>
      ) : null}
      <div className="mt-14 grid gap-x-16 gap-y-12 lg:grid-cols-2">
        <CountTable
          caption="By verification status"
          total={summary.total}
          rows={VERIFICATION_STATES.map((state) => ({
            label: STATE_DISPLAY[state].label,
            count: summary.by_state[state] ?? 0,
            mark: (
              <span className="grid size-8 place-items-center rounded-full bg-raised font-display text-small font-extrabold">
                {STATE_DISPLAY[state].symbol}
              </span>
            ),
          }))}
        />
        <CountTable
          caption="By barrier type"
          total={summary.total}
          rows={BARRIER_TYPES.map((type) => ({
            label: BARRIER_TYPE_LABELS[type],
            count: summary.by_type[type] ?? 0,
            mark: <BarrierIcon type={type} className="size-7" />,
          }))}
        />
      </div>
      <a
        className="af-button-secondary mt-10"
        download="accessforge-pilot-summary.csv"
        href={dataUri("text/csv", summaryCsv(summary))}
      >
        <Download aria-hidden="true" className="size-5" />
        Download pilot summary (CSV)
      </a>
    </>
  );
}

function CountTable({
  caption,
  rows,
  total,
}: {
  readonly caption: string;
  readonly rows: readonly {
    readonly label: string;
    readonly count: number;
    readonly mark: ReactNode;
  }[];
  readonly total: number;
}) {
  return (
    <table className="w-full border-collapse">
      <caption className="af-h3 mb-3 text-left">{caption}</caption>
      <thead className="sr-only">
        <tr>
          <th scope="col">Group</th>
          <th scope="col">Reports</th>
        </tr>
      </thead>
      <tbody>
        {rows.map(({ label, count, mark }, index) => (
          <tr key={label} className="border-t border-line/60">
            <th scope="row" className="py-3 pr-4 text-left font-semibold">
              <span className="flex items-center gap-3">
                <span aria-hidden="true" className="shrink-0">
                  {mark}
                </span>
                {label}
              </span>
            </th>
            <td className="w-1/2 py-3">
              <span className="flex items-center gap-3">
                <span className="w-9 shrink-0 text-right font-bold tabular-nums">{count}</span>
                <span aria-hidden="true" className="h-2.5 flex-1 rounded-full bg-raised">
                  <span
                    className="af-fill block h-full origin-left rounded-full bg-primary"
                    style={
                      {
                        width: `${total ? (count / total) * PERCENT : 0}%`,
                        "--i": index,
                      } as CSSProperties
                    }
                  />
                </span>
              </span>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
