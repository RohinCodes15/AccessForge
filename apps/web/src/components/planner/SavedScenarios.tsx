import {
  DATASET_LABELS,
  formatNumber,
  isCityDataset,
  recommended,
  repairNames,
  type Plan,
} from "@/lib/planning-api";
import { TD } from "./result-styles";
import { ScrollTable } from "./ScrollTable";

/** The plans kept for comparison, one row each. */
export function SavedScenarios({
  saved,
  onRemove,
}: {
  readonly saved: readonly Plan[];
  readonly onRemove: (plan: Plan) => void;
}) {
  if (!saved.length)
    return (
      <p className="mt-4 text-muted">
        No saved scenarios yet. Save this one, change the budget or network, and run again to
        compare them side by side.
      </p>
    );
  return (
    <ScrollTable
      label="Saved scenarios"
      caption="Saved scenarios, recommended plan for each"
      headings={[
        "Network",
        "Budget",
        "Spent",
        "Access before",
        "Access after",
        "Repairs",
        "Remove",
      ]}
      className="mt-5"
      tableClassName="min-w-[48rem]"
    >
      {saved.map((item) => {
        const best = recommended(item);
        const name = `${DATASET_LABELS[item.dataset]} at budget ${formatNumber(item.budget)}`;
        return (
          <tr
            key={`${item.dataset}-${item.budget}-${item.snapshot_id ?? ""}-${item.equity_weighting}`}
            className="af-unfold"
          >
            <th scope="row" className={`${TD} text-left font-semibold text-ink`}>
              {DATASET_LABELS[item.dataset]}
              {isCityDataset(item.dataset) && item.equity_weighting !== undefined
                ? ` (equity ${item.equity_weighting ? "on" : "off"})`
                : ""}
            </th>
            <td className={TD}>{formatNumber(item.budget)}</td>
            <td className={TD}>{formatNumber(best.total_cost)}</td>
            <td className={TD}>{formatNumber(item.accessibility_before)}</td>
            <td className={TD}>
              {formatNumber(best.accessibility_after)} (+{formatNumber(best.delta_a)})
            </td>
            <td className={TD}>{repairNames(item.network, best.selected_repair_ids)}</td>
            <td className={TD}>
              <button
                type="button"
                className="af-link min-h-11 cursor-pointer"
                aria-label={`Remove ${name}`}
                onClick={() => onRemove(item)}
              >
                Remove
              </button>
            </td>
          </tr>
        );
      })}
    </ScrollTable>
  );
}
