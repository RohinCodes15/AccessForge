import {
  formatNumber,
  recommended,
  repairName,
  repairNames,
  repairSummary,
  type Plan,
} from "@/lib/planning-api";
import { profileLabel } from "@/lib/routing-api";
import { groupName } from "@/lib/trips";
import { Odometer } from "@/components/ui/Odometer";
import { MethodComparison } from "./MethodComparison";
import { NetworkDiagram } from "./NetworkDiagram";
import { PlacesReconnected } from "./PlacesReconnected";
import { PERCENT, TD } from "./result-styles";
import { GainBar, ScrollTable } from "./ScrollTable";

const CARD = "af-card p-5 sm:p-7";

const list = (values: readonly string[]) => (values.length ? values.join(", ") : "None");

export function PlanResults({ plan }: { readonly plan: Plan }) {
  const best = recommended(plan);
  const money = (amount: number) => `${plan.currency === "USD" ? "$" : ""}${formatNumber(amount)}`;
  const cheapest = Math.min(...plan.network.repairs.map(({ cost }) => cost));
  const gainShare =
    plan.accessibility_before > 0 ? (best.delta_a / plan.accessibility_before) * PERCENT : null;

  return (
    <>
      <section
        aria-labelledby="plan-heading"
        className={`${CARD} grid gap-x-12 gap-y-8 overflow-hidden lg:grid-cols-[minmax(0,24rem)_minmax(0,1fr)]`}
      >
        <div>
          <h3 id="plan-heading" className="af-h3">
            Recommended plan
          </h3>
          <div className="mt-4">
            <PlacesReconnected
              plan={plan}
              planKey={`${plan.dataset}-${plan.budget}-${plan.snapshot_id}-${plan.equity_weighting}`}
            />
          </div>
        </div>
        <dl className="af-divider grid content-center divide-y divide-ink/12">
          <Stat
            label="Budget used"
            value={`${money(best.total_cost)} of ${money(plan.budget)}`}
            note={`${plan.currency === "USD" ? "Modeled USD." : "Cost units."} All ${plan.network.repairs.length} repairs together cost ${money(plan.total_repair_cost)}.`}
          />
          <Stat
            label="Modeled access"
            value={`${formatNumber(plan.accessibility_before)} to ${formatNumber(best.accessibility_after)}`}
            note={
              gainShare === null
                ? `Gain of ${formatNumber(best.delta_a)} weighted reachable destinations.`
                : `Gain of ${formatNumber(best.delta_a)} weighted reachable destinations (${formatNumber(gainShare)}%).`
            }
          />
          <Stat
            label="Repairs selected"
            value={`${best.selected_repair_ids.length} of ${plan.network.repairs.length}`}
            note={`Chosen together, not ranked one by one.${plan.currency === "USD" && plan.equity_weighting !== undefined ? ` Equity weighting ${plan.equity_weighting ? "on" : "off"} for this plan.` : ""}`}
          />
        </dl>
        {best.selected_repair_ids.length === 0 ? (
          <p className="rounded-card bg-warning-soft p-4 text-ink lg:col-span-2">
            No combination of repairs within this budget improves modeled access. The cheapest
            single repair costs {money(cheapest)}
            {plan.currency === "USD" ? "" : " cost units"}, and some repairs only help when funded
            together. Try a larger budget.
          </p>
        ) : null}
      </section>

      {best.explanations.length ? <WhyTheseRepairs plan={plan} /> : null}
      <div className="grid gap-6 lg:grid-cols-2">
        <NetworkDiagram
          network={plan.network}
          selected={best.selected_repair_ids}
          synthetic={plan.synthetic}
        />
        <Candidates plan={plan} money={money} />
      </div>
      {plan.plans.length > 1 ? (
        <div className={CARD}>
          <MethodComparison plan={plan} />
        </div>
      ) : null}
      <WhoGains plan={plan} />
    </>
  );
}

function Stat({
  label,
  value,
  note,
}: {
  readonly label: string;
  readonly value: string;
  readonly note: string;
}) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 py-4">
      <dt className="font-semibold text-ink">{label}</dt>
      <dd className="af-h2 text-[1.625rem] leading-none sm:text-[2rem]">
        <Odometer text={value} />
      </dd>
      <dd className="w-full text-small text-muted">{note}</dd>
    </div>
  );
}

function WhyTheseRepairs({ plan }: { readonly plan: Plan }) {
  const best = recommended(plan);
  const swing = Math.round(plan.cost_perturbation_fraction * PERCENT);
  const costs = new Map(plan.network.repairs.map(({ id, cost }) => [id, cost]));
  const most = Math.max(...best.explanations.map((item) => item.marginal_delta_a));
  return (
    <section aria-labelledby="why-heading" className={CARD}>
      <h3 id="why-heading" className="af-h3">
        Why these repairs
      </h3>
      <p className="mt-2 max-w-[70ch] text-muted">
        “Access lost without it” is the modeled gain that disappears if that one repair is dropped
        from the plan. These amounts overlap and do not add up to the total.
      </p>
      <ScrollTable
        label="Why these repairs"
        caption="Each selected repair, what it fixes, and what the model loses without it"
        headings={[
          "Repair",
          "Fixes",
          "Cost",
          "Access lost without it",
          "Works together with",
          "Who gains",
          `Still chosen if costs shift ±${swing}%`,
        ]}
        className="mt-5"
        tableClassName="min-w-[56rem]"
      >
        {best.explanations.map((item) => (
          <tr key={item.repair_id}>
            <th scope="row" className={`${TD} text-left font-semibold whitespace-nowrap text-ink`}>
              {repairName(plan.network, item.repair_id)}
            </th>
            <td className={TD}>{repairSummary(plan.network, item.repair_id)}</td>
            <td className={`${TD} tabular-nums`}>{formatNumber(costs.get(item.repair_id) ?? 0)}</td>
            <td className={`${TD} min-w-40`}>
              <GainBar
                value={formatNumber(item.marginal_delta_a)}
                share={most > 0 ? item.marginal_delta_a / most : 0}
                isBest
              />
            </td>
            <td className={TD}>{repairNames(plan.network, item.complementary_repair_ids)}</td>
            <td className={TD}>
              {list(item.profiles_benefiting.map(profileLabel))}
              <span className="block text-muted">
                Reaching: {list(item.destination_categories)}
              </span>
            </td>
            <td className={TD}>{item.stable_under_cost_perturbation ? "Yes" : "No"}</td>
          </tr>
        ))}
      </ScrollTable>
    </section>
  );
}

function Candidates({
  plan,
  money,
}: {
  readonly plan: Plan;
  readonly money: (amount: number) => string;
}) {
  const chosen = recommended(plan).selected_repair_ids;
  // Every repair of a kind is priced from the same sources, so each source is named once.
  const sources = [
    ...new Map(
      plan.network.repairs.flatMap((repair) =>
        (repair.cost_sources ?? []).map((source) => [source.url, source] as const),
      ),
    ).values(),
  ];
  return (
    <section aria-labelledby="candidates-heading" className={`${CARD} flex min-w-0 flex-col`}>
      <h3 id="candidates-heading" className="af-h3">
        Repairs to choose from
      </h3>
      <ScrollTable
        label="Repair candidates"
        caption="All repair candidates in this network"
        headings={["Repair", "Fixes", "Cost", "In plan"]}
        className="mt-4 max-h-96"
      >
        {plan.network.repairs.map((repair) => {
          const isChosen = chosen.includes(repair.id);
          return (
            <tr key={repair.id} className={isChosen ? "bg-lamp-soft text-ink" : "text-muted"}>
              <th scope="row" className={`${TD} text-left font-semibold whitespace-nowrap`}>
                {repairName(plan.network, repair.id)}
              </th>
              <td className={TD}>{repairSummary(plan.network, repair.id)}</td>
              <td className={`${TD} tabular-nums`}>
                {money(repair.cost)}
                {repair.cost_low && repair.cost_high ? (
                  <span className="block">
                    {money(repair.cost_low)} to {money(repair.cost_high)}
                  </span>
                ) : null}
              </td>
              <td className={`${TD} whitespace-nowrap ${isChosen ? "font-bold text-accent" : ""}`}>
                {isChosen ? "✓ Yes" : "No"}
              </td>
            </tr>
          );
        })}
      </ScrollTable>
      {sources.length ? (
        <div className="mt-4 text-small text-muted">
          <p>Costs are modeled from published prices:</p>
          <ul className="mt-1 list-disc space-y-1 pl-5 marker:text-control">
            {sources.map(({ url, tier, name }) => (
              <li key={url}>
                <a className="af-link" href={url}>
                  {name}
                </a>{" "}
                ({tier} estimate)
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}

function WhoGains({ plan }: { readonly plan: Plan }) {
  const best = recommended(plan);
  const groups = [
    {
      heading: "Mobility profile",
      gains: Object.entries(best.delta_a_by_profile).map(
        ([key, value]) => [profileLabel(key), value] as const,
      ),
    },
    {
      heading: "Homes",
      gains: Object.entries(best.delta_a_by_group).map(
        ([key, value]) => [groupName(key), value] as const,
      ),
    },
  ];
  return (
    <section aria-labelledby="who-heading" className={CARD}>
      <h3 id="who-heading" className="af-h3">
        Who gains in the recommended plan
      </h3>
      <div className="mt-4 grid gap-6 sm:grid-cols-2">
        {groups.map(({ heading, gains }) => (
          <ScrollTable
            key={heading}
            label={`Gain by ${heading.toLowerCase()}`}
            caption={`Gain by ${heading.toLowerCase()}`}
            headings={[heading, "Modeled gain"]}
          >
            {gains.map(([name, value]) => (
              <tr key={name}>
                <th scope="row" className={`${TD} text-left font-normal text-ink`}>
                  {name}
                </th>
                <td className={`${TD} w-1/2`}>
                  <GainBar
                    value={formatNumber(value)}
                    share={best.delta_a > 0 ? value / best.delta_a : 0}
                    isBest
                  />
                </td>
              </tr>
            ))}
          </ScrollTable>
        ))}
      </div>
      <p className="mt-4 max-w-[70ch] text-small text-muted">
        The engine reports how gains are distributed. It does not yet optimize for an equity target,
        so no fairness guarantee is implied.
      </p>
    </section>
  );
}
