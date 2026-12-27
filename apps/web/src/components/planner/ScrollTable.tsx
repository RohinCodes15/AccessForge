import type { ReactNode } from "react";
import { repairName, repairSummary, type Network } from "@/lib/planning-api";
import { TD, TH } from "./result-styles";

/** A result table that scrolls inside its own frame, by keyboard too, and never widens the page. */
export function ScrollTable({
  label,
  caption,
  headings,
  className = "",
  tableClassName = "",
  children,
}: {
  /** Names the scrolling frame. */
  readonly label: string;
  /** Read out with the table; not drawn. */
  readonly caption: string;
  readonly headings: readonly string[];
  readonly className?: string;
  readonly tableClassName?: string;
  /** The rows. */
  readonly children: ReactNode;
}) {
  return (
    <div
      role="region"
      aria-label={`${label}, scrollable table`}
      tabIndex={0}
      className={`af-divider af-more relative overflow-auto rounded-control border bg-abyss/35 ${className}`}
    >
      <table className={`w-full border-collapse text-small ${tableClassName}`}>
        <caption className="sr-only">{caption}</caption>
        <thead className="sticky top-0 z-10 bg-surface">
          <tr>
            {headings.map((heading) => (
              <th key={heading} scope="col" className={TH}>
                {heading}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

/** The first cell of a repair's row: its name, and what it fixes under it. */
export function RepairHeader({ network, id }: { readonly network: Network; readonly id: string }) {
  return (
    <th scope="row" className={`${TD} text-left font-normal`}>
      <span className="block font-semibold whitespace-nowrap text-ink">
        {repairName(network, id)}
      </span>
      {repairSummary(network, id)}
    </th>
  );
}

/** A number with its share of the largest one as a bar that grows in. */
export function GainBar({
  value,
  share,
  isBest = false,
  children,
}: {
  readonly value: string;
  /** 0 to 1. */
  readonly share: number;
  readonly isBest?: boolean;
  readonly children?: ReactNode;
}) {
  return (
    <>
      <span className="font-bold text-ink tabular-nums">{value}</span>
      {children}
      <span aria-hidden="true" className="mt-2 block h-2.5 rounded-full bg-abyss">
        <span
          style={{ width: `${share * 100}%` }}
          className={`af-fill block h-full rounded-full ${isBest ? "bg-lamp" : "bg-control"}`}
        />
      </span>
    </>
  );
}
