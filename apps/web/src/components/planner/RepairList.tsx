import { formatDollars, repairsCost } from "@/lib/city-planning";
import { formatNumber, recommended, type Network, type Plan } from "@/lib/planning-api";
import { CostSources } from "./CostSources";
import { TD } from "./result-styles";
import { RepairHeader, ScrollTable } from "./ScrollTable";

/** Every repair on the map in words, with what the plan chose and why the count is what it is. */
export function RepairList({
  plan,
  network,
  dollars,
  className = "",
}: {
  /** Missing while the plan for this budget is being worked out. */
  readonly plan: Plan | null | undefined;
  readonly network: Network;
  readonly dollars: number;
  readonly className?: string;
}) {
  const chosenIds = plan ? recommended(plan).selected_repair_ids : [];
  const chosenFirst = [...network.repairs].sort(
    (a, b) => Number(chosenIds.includes(b.id)) - Number(chosenIds.includes(a.id)),
  );
  return (
    <section
      aria-labelledby="repair-list-heading"
      className={`af-card flex min-w-0 flex-col p-5 sm:p-7 ${className}`}
    >
      <h3 id="repair-list-heading" className="af-h3">
        Repairs on the map
      </h3>
      <p role="status" className="mt-2 text-ink">
        {summary(plan, network, dollars)}
      </p>
      <ScrollTable
        label="Repairs on the map"
        caption="Every repair on the map, chosen repairs first"
        headings={["Repair", "Plan", "Typical cost"]}
        className="mt-4 max-h-96 min-h-0 lg:max-h-none lg:flex-1 lg:basis-0"
      >
        {chosenFirst.map(({ id }) => {
          const cost = repairsCost(network, [id]);
          const isChosen = chosenIds.includes(id);
          const price = network.repairs
            .find((repair) => repair.id === id)
            ?.cost_sources?.find(({ tier }) => tier === "typical");
          return (
            <tr key={id} className={isChosen ? "af-unfold bg-lamp-soft text-ink" : "text-muted"}>
              <RepairHeader network={network} id={id} />
              <td className={`${TD} whitespace-nowrap ${isChosen ? "font-bold text-primary" : ""}`}>
                {isChosen ? "✓ Chosen" : "Not chosen"}
              </td>
              <td className={`${TD} tabular-nums`}>
                {price ? (
                  <a
                    className="af-link"
                    href={price.url}
                    aria-label={`Price source for ${formatDollars(cost.typical)}: ${price.name}`}
                  >
                    {formatDollars(cost.typical)}
                  </a>
                ) : (
                  formatDollars(cost.typical)
                )}
              </td>
            </tr>
          );
        })}
      </ScrollTable>
      <CostSources repairs={network.repairs} />
    </section>
  );
}

function summary(plan: Plan | null | undefined, network: Network, dollars: number): string {
  if (!network.repairs.length && network.barriers.length)
    return "The barriers recorded on this network have no priced repair, so there is nothing to choose. That does not mean the streets are clear.";
  if (!network.repairs.length)
    return "No recorded barrier blocks wheelchair users on this network, so there is nothing to repair. That can also mean nobody has recorded one yet.";
  if (!plan) return `Planning for ${formatDollars(dollars)}…`;
  const best = recommended(plan);
  const count = best.selected_repair_ids.length;
  if (!count) return `The planner selected no repairs at ${formatDollars(dollars)}.`;
  const cost = repairsCost(network, best.selected_repair_ids);
  return `Chosen: ${count} ${count === 1 ? "repair" : "repairs"}, first in the list. Typical cost ${formatDollars(cost.typical)}, range ${formatDollars(cost.low)} to ${formatDollars(cost.high)}. Modeled access ${formatNumber(plan.accessibility_before)} to ${formatNumber(best.accessibility_after)}.`;
}
