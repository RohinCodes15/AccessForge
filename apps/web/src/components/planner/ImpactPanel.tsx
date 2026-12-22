"use client";

import { Odometer } from "@/components/ui/Odometer";
import { formatDollars, repairsCost } from "@/lib/city-planning";
import { formatNumber, recommended, repairName, type Plan } from "@/lib/planning-api";
import { PlacesReconnected } from "./PlacesReconnected";
import { lightUpDelay } from "./plan-pins";

/** What the current budget buys: rolling numbers, and a bar that fills one repair at a time. */
export function ImpactPanel({
  plan,
  isUpdating,
}: {
  /** The latest finished plan; it stays while the next one is worked out. */
  readonly plan: Plan;
  readonly isUpdating: boolean;
}) {
  const best = recommended(plan);
  const chosenIds = best.selected_repair_ids;
  return (
    <section
      aria-labelledby="impact-heading"
      aria-busy={isUpdating}
      className="af-panel space-y-5 p-5 sm:p-6"
    >
      <h3 id="impact-heading" className="af-display text-2xl">
        What {formatDollars(plan.budget)} does
      </h3>
      <div className="grid gap-5 md:grid-cols-[1.2fr_1fr]">
        <PlacesReconnected
          network={plan.network}
          repairIds={chosenIds}
          planKey={`${plan.snapshot_id}-${plan.budget}-${plan.equity_weighting}`}
        />
        <dl className="grid grid-cols-2 content-center gap-5">
          <Figure label="Modeled access before" value={formatNumber(plan.accessibility_before)} />
          <Figure label="Modeled access after" value={formatNumber(best.accessibility_after)} />
        </dl>
      </div>
      <CostBar plan={plan} chosenIds={chosenIds} isUpdating={isUpdating} />
    </section>
  );
}

function Figure({ label, value }: { readonly label: string; readonly value: string }) {
  return (
    <div>
      <dt className="text-sm leading-snug text-muted">{label}</dt>
      <dd className="mt-1 font-display text-4xl leading-none font-bold text-ink">
        <Odometer text={value} />
      </dd>
    </div>
  );
}

function CostBar({
  plan,
  chosenIds,
  isUpdating,
}: {
  readonly plan: Plan;
  readonly chosenIds: readonly string[];
  readonly isUpdating: boolean;
}) {
  const spent = repairsCost(plan.network, chosenIds).typical;
  const share = (cost: number) => `${plan.budget > 0 ? (cost / plan.budget) * 100 : 0}%`;
  return (
    <div>
      <p className="flex flex-wrap justify-between gap-x-4 text-sm text-ink">
        <span className="font-semibold">Typical cost {formatDollars(spent)}</span>
        <span className="text-muted">Budget {formatDollars(plan.budget)}</span>
      </p>
      <div
        aria-hidden="true"
        className="mt-2 flex h-7 overflow-hidden rounded-md border-2 border-ink bg-canvas"
      >
        {isUpdating
          ? null
          : chosenIds.map((id, index) => (
              <span
                key={`${plan.budget}-${id}`}
                title={repairName(plan.network, id)}
                style={{
                  width: share(repairsCost(plan.network, [id]).typical),
                  // In step with the markers lighting up on the map.
                  animationDelay: `${lightUpDelay(index, chosenIds.length)}ms`,
                }}
                className="af-fill h-full border-r border-ink bg-marker last:border-r-2"
              />
            ))}
      </div>
    </div>
  );
}
