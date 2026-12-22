import { Badge } from "@/components/ui/Badge";
import {
  METHOD_LABELS,
  METHOD_NOTES,
  formatNumber,
  recommended,
  repairNames,
  type Plan,
} from "@/lib/planning-api";
import { PERCENT, TD } from "./result-styles";
import { GainBar, ScrollTable } from "./ScrollTable";

// The comparison is a demonstration of the method, not a measured result, so its assumptions
// sit next to it in plain words. The last two notes appear only when the data calls for them.
const ASSUMPTIONS = [
  "Every method is scored with AccessForge's own access model, the same score “Best combination” is built to maximize, so it wins on this measure by design. A different measure could rank the methods differently.",
  "The other three are simplified rules written for this comparison. They are not the City of Fremont's process or any real repair program.",
  "Every method gets the same network, budget, and repair costs.",
  "A share of 0% means that method's repairs add nothing to the modeled access score under these assumptions. It is not a prediction of what would happen on real streets.",
] as const;
const TIED_SEVERITY_NOTE =
  "Here every repair has the same severity and the same cost, so “Worst severity first” has nothing to rank. It takes repairs in the order of their internal IDs, so its result here says nothing about ranking by severity in general.";
const NOTHING_ALONE_NOTE =
  "No single repair raises the modeled score on its own within this budget, so “One repair at a time” stops before choosing any. Repairs that only work together are what it cannot see.";

/** True when "Worst severity first" (B1) can only fall back to ID order: one severity, one cost. */
function severityRankIsTied(plan: Plan): boolean {
  const severity = new Map(plan.network.barriers.map((b) => [b.id, b.severity]));
  const rankKeys = new Set(
    plan.network.repairs.map((repair) => {
      const worst = Math.max(0, ...repair.barrier_ids.map((id) => severity.get(id) ?? 0));
      return `${worst}|${repair.cost}`;
    }),
  );
  return plan.network.repairs.length > 1 && rankKeys.size === 1;
}

/** True when the greedy method chose nothing although some combination gains. */
function singleRepairsGainNothing(plan: Plan, bestGain: number): boolean {
  const greedy = plan.plans.find((item) => item.method === "B3");
  return greedy !== undefined && greedy.selected_repair_ids.length === 0 && bestGain > 0;
}

export function assumptionNotes(plan: Plan): readonly string[] {
  const bestGain = recommended(plan).delta_a;
  return [
    ...ASSUMPTIONS,
    ...(severityRankIsTied(plan) ? [TIED_SEVERITY_NOTE] : []),
    ...(singleRepairsGainNothing(plan, bestGain) ? [NOTHING_ALONE_NOTE] : []),
  ];
}

export function MethodComparison({ plan }: { readonly plan: Plan }) {
  const best = recommended(plan);
  return (
    <section aria-labelledby="methods-heading">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <h3 id="methods-heading" className="af-h3">
          How other ways of choosing compare
        </h3>
        <Badge label="Illustrative comparison" tone="modeled" />
      </div>
      <p className="mt-2 max-w-[70ch] text-muted">
        Same network, same budget, same scoring. It shows how simple ranking rules can miss repairs
        that only help together. It is not a measured result about any real program.
      </p>
      <ScrollTable
        label="Method comparison"
        caption="Illustrative comparison. Modeled gain of each selection method"
        headings={["Method", "Repairs chosen", "Cost", "Modeled gain"]}
        className="mt-5"
        tableClassName="min-w-[46rem]"
      >
        {plan.plans.map((item) => {
          const share = best.delta_a > 0 ? item.delta_a / best.delta_a : 0;
          const isBest = item.method === best.method;
          return (
            <tr key={item.method} className={isBest ? "bg-lamp-soft" : undefined}>
              <th scope="row" className={`${TD} w-[38%] text-left text-ink`}>
                <span className="font-semibold">{METHOD_LABELS[item.method]}</span>
                <span className="mt-0.5 block font-normal text-muted">
                  {METHOD_NOTES[item.method]}
                </span>
              </th>
              <td className={TD}>{repairNames(plan.network, item.selected_repair_ids)}</td>
              <td className={`${TD} tabular-nums`}>{formatNumber(item.total_cost)}</td>
              <td className={`${TD} w-[32%]`}>
                <GainBar value={formatNumber(item.delta_a)} share={share} isBest={isBest}>
                  <span className="block text-muted">
                    {formatNumber(share * PERCENT)}% of the best plan&apos;s modeled gain
                  </span>
                </GainBar>
              </td>
            </tr>
          );
        })}
      </ScrollTable>
      <div className="mt-5 max-w-[78ch] text-small text-muted">
        <h4 className="font-semibold text-ink">What this comparison assumes</h4>
        <ul className="mt-2 list-disc space-y-1.5 pl-5 marker:text-control">
          {assumptionNotes(plan).map((note) => (
            <li key={note}>{note}</li>
          ))}
        </ul>
      </div>
    </section>
  );
}
