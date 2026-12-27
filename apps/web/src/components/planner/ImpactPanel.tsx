"use client";

import { Odometer } from "@/components/ui/Odometer";
import { formatDollars, repairsCost } from "@/lib/city-planning";
import {
  formatNumber,
  recommended,
  repairName,
  type Plan,
  type WheelchairImpact,
} from "@/lib/planning-api";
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
      className="flex flex-col justify-between gap-6 p-5 sm:p-7"
    >
      <div>
        <h3 id="impact-heading" className="af-h3">
          What {formatDollars(plan.budget)} does
        </h3>
        <div className="mt-4">
          <PlacesReconnected
            plan={plan}
            // Only a different set of repairs is a new plan to celebrate, not every new budget.
            planKey={`${plan.snapshot_id}-${chosenIds.join()}-${plan.equity_weighting}`}
          />
        </div>
      </div>
      <CostBar plan={plan} chosenIds={chosenIds} isUpdating={isUpdating} />
      {best.wheelchair_impact ? <Reach impact={best.wheelchair_impact} /> : null}
      <dl className="grid grid-cols-2 items-end gap-5">
        <Figure
          label="Modeled access before"
          value={formatNumber(Math.round(plan.accessibility_before))}
        />
        <Figure
          label="Modeled access after"
          value={formatNumber(Math.round(best.accessibility_after))}
        />
      </dl>
      <ReportLink dataset={plan.dataset} />
    </section>
  );
}

function Reach({ impact }: { readonly impact: WheelchairImpact }) {
  const homes =
    impact.residents === null
      ? { label: "Sample homes", value: impact.sample_origins ?? 0 }
      : { label: "Residents", value: impact.residents };
  return (
    <div>
      <h4 id="reach-heading" className="text-small font-semibold text-ink">
        New wheelchair trips (modeled)
      </h4>
      <dl aria-labelledby="reach-heading" className="mt-2 grid grid-cols-3 items-end gap-3">
        <Figure label={homes.label} value={formatNumber(Math.round(homes.value))} />
        <Figure label="Clinics" value={formatNumber(impact.clinics)} />
        <Figure label="Transit stops" value={formatNumber(impact.transit_stops)} />
      </dl>
      <p className="mt-2 text-caption text-muted">
        {impact.residents === null
          ? "Sample homes that can newly reach at least one place."
          : "Residents counts everyone in 2020 Census blocks that can newly reach at least one place, not wheelchair users."}{" "}
        Clinics and stops are newly reachable from at least one block.
      </p>
    </div>
  );
}

/** The one-page report is printed ahead of time, for one budget and setting. */
function ReportLink({ dataset }: { readonly dataset: Plan["dataset"] }) {
  if (!dataset.startsWith("city:")) return null;
  return (
    <div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <a
          className="af-button-secondary"
          href={`/reports/${dataset.slice("city:".length)}.pdf`}
          download
        >
          Download report
        </a>
        {/* The PDF carries no tags for screen readers; the same report as a web page does. */}
        <a className="af-link text-small" href={`/reports/${dataset.slice("city:".length)}.html`}>
          Read it as a web page
        </a>
      </div>
      <p className="mt-2 text-caption text-muted">
        PDF of the $10,000 plan that favors clinics, transit and schools.
      </p>
    </div>
  );
}

function Figure({ label, value }: { readonly label: string; readonly value: string }) {
  return (
    <div>
      <dt className="text-small leading-snug text-muted">{label}</dt>
      <dd className="af-h2 mt-1 text-[1.75rem] leading-none">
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
      <p className="flex flex-wrap justify-between gap-x-4 text-small text-ink">
        <span className="font-semibold">Typical cost {formatDollars(spent)}</span>
        <span className="text-muted">Budget {formatDollars(plan.budget)}</span>
      </p>
      <div
        aria-hidden="true"
        className="mt-2 flex h-5 gap-0.5 overflow-hidden rounded-full bg-abyss p-1 shadow-[inset_0_1px_4px_rgb(0_0_0/0.6)]"
      >
        {isUpdating
          ? null
          : chosenIds.map((id, index) => (
              <span
                key={id}
                title={repairName(plan.network, id)}
                style={{
                  width: share(repairsCost(plan.network, [id]).typical),
                  // In step with the markers lighting up on the map.
                  animationDelay: `${lightUpDelay(index, chosenIds.length)}ms`,
                }}
                className="af-fill h-full rounded-xs bg-lamp first:rounded-l-full last:rounded-r-full"
              />
            ))}
      </div>
    </div>
  );
}
