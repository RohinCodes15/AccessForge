import { Badge } from "@/components/ui/Badge";
import { SeverityMeter } from "@/components/ui/SeverityMeter";
import { TD } from "@/components/planner/result-styles";
import { ScrollTable } from "@/components/planner/ScrollTable";
import { BARRIER_TYPE_LABELS, type BarrierType, type Severity } from "@/lib/barriers";
import { formatNumber, repairName, repairNames, type Network } from "@/lib/planning-api";
import {
  STATUS_WORDS,
  distanceText,
  profileLabel,
  routeSummary,
  type RouteAnalysis,
  type RouteImpact,
  type RouteOutcome,
} from "@/lib/routing-api";
import { homeName, placeShortName } from "@/lib/trips";
import { RouteRide } from "./RouteRide";
import { tripLane } from "./trip-lane";

const SNAPSHOT_PREFIX_LENGTH = 12;
const NO_BARRIERS: ReadonlySet<string> = new Set();
const ROW_HEADING = `${TD} text-left font-semibold text-ink`;

function outcomeDetail(outcome: RouteOutcome, thresholdM: number): string {
  if (outcome.status === "no_route")
    return outcome.reason === "barrier"
      ? "Recorded barriers block every path."
      : `No path within ${formatNumber(thresholdM)} m.`;
  const count = outcome.barriers_on_route.length;
  return `${distanceText(outcome)}, ${count} barrier${count === 1 ? "" : "s"} on route`;
}

function percent(value: number): string {
  return `${Math.round(value * 100)}%`;
}

/**
 * Impacts for the displayed trip. An empty list means no repair improves it. Impacts that
 * describe other trips are stale or mismatched, so they are hidden rather than shown.
 */
function impactsForTrip(analysis: RouteAnalysis): readonly RouteImpact[] | null {
  const impacts = analysis.route_impacts;
  if (!impacts || impacts.length === 0) return impacts ?? null;
  const matching = impacts.filter(
    (impact) =>
      impact.profile_id === analysis.profile_id &&
      impact.origin_id === analysis.origin_id &&
      impact.destination_id === analysis.destination_id,
  );
  return matching.length > 0 ? matching : null;
}

type ResultsProps = { readonly analysis: RouteAnalysis; readonly network: Network };

export function RouteResults({ analysis, network }: ResultsProps) {
  const summary = routeSummary(analysis, (id) => repairName(network, id));
  const repaired = new Set(
    network.repairs
      .filter(({ id }) => analysis.recommended_repair_ids.includes(id))
      .flatMap(({ barrier_ids }) => barrier_ids),
  );
  return (
    <div className="space-y-6">
      <section aria-labelledby="route-summary-heading" className="af-card p-5 sm:p-8">
        <h2 id="route-summary-heading" className="af-h2">
          Route summary for {profileLabel(analysis.profile_id)}
        </h2>
        <RouteRide
          // Another trip is another street.
          key={`${analysis.origin_id}-${analysis.destination_id}-${analysis.profile_id}-${analysis.budget}-${analysis.snapshot_id}`}
          profileId={analysis.profile_id}
          today={tripLane(analysis, analysis.current, NO_BARRIERS)}
          after={tripLane(analysis, analysis.after_repairs, repaired)}
        >
          {summary.map((sentence) => (
            <li key={sentence} className="af-divider border-t pt-4 text-muted">
              {sentence}
            </li>
          ))}
        </RouteRide>
      </section>
      <div className="grid gap-6 xl:grid-cols-2">
        <Comparison analysis={analysis} network={network} />
        <DirectPath analysis={analysis} network={network} />
      </div>
      <section aria-labelledby="route-limits-heading" className="pt-2">
        <h2 id="route-limits-heading" className="af-h3">
          Limits of this result
        </h2>
        <ul className="mt-3 max-w-[74ch] list-disc space-y-1.5 pl-5 text-small text-muted marker:text-control">
          {analysis.limitations.map((limit) => (
            <li key={limit}>{limit}</li>
          ))}
          <li>
            Network snapshot {analysis.snapshot_id.slice(0, SNAPSHOT_PREFIX_LENGTH)}, engine version{" "}
            {analysis.engine_version}.
          </li>
        </ul>
      </section>
    </div>
  );
}

function Comparison({ analysis, network }: ResultsProps) {
  const impacts = impactsForTrip(analysis);
  const names = analysis.recommended_repair_ids.length
    ? repairNames(network, analysis.recommended_repair_ids)
    : "none";
  const rows = [
    ["Current", analysis.current],
    [`Simulation with recommended repairs (${names})`, analysis.after_repairs],
  ] as const;
  return (
    <section aria-labelledby="route-comparison-heading" className="af-card min-w-0 p-5 sm:p-7">
      <h3 id="route-comparison-heading" className="af-h3">
        Before and after in numbers
      </h3>
      <ScrollTable
        label="Before and after"
        caption="Current network compared with the network after recommended repairs"
        headings={["Network state", "Modeled status", "Detail"]}
        className="mt-4"
        tableClassName="min-w-[28rem]"
      >
        {rows.map(([state, outcome]) => (
          <tr key={state}>
            <th scope="row" className={ROW_HEADING}>
              {state}
            </th>
            <td className={TD}>{STATUS_WORDS[outcome.status]}</td>
            <td className={TD}>{outcomeDetail(outcome, analysis.threshold_m)}</td>
          </tr>
        ))}
      </ScrollTable>
      {impacts?.length ? (
        <ScrollTable
          label="Modeled reach"
          caption="Modeled reach for this trip, before and after recommended repairs (simulation)"
          headings={["Trip", "Reach before", "Simulated reach after", "Repairs that add reach"]}
          className="mt-4"
          tableClassName="min-w-[28rem]"
        >
          {impacts.map((impact) => (
            <tr key={`${impact.origin_id} ${impact.destination_id}`}>
              <th scope="row" className={ROW_HEADING}>
                {homeName(network, impact.origin_id)} to{" "}
                {placeShortName(network, impact.destination_id)}
              </th>
              <td className={`${TD} tabular-nums`}>{percent(impact.modeled_reach_before)}</td>
              <td className={`${TD} font-bold text-success tabular-nums`}>
                {percent(impact.modeled_reach_after)}
              </td>
              <td className={TD}>{repairNames(network, impact.contributing_repair_ids)}</td>
            </tr>
          ))}
        </ScrollTable>
      ) : impacts ? (
        <p className="mt-4 text-muted">
          No recommended repair improves modeled reach for this trip.
        </p>
      ) : null}
    </section>
  );
}

function DirectPath({ analysis, network }: ResultsProps) {
  return (
    <section aria-labelledby="direct-path-heading" className="af-card min-w-0 p-5 sm:p-7">
      <h3 id="direct-path-heading" className="af-h3">
        Barriers on the direct path
      </h3>
      {analysis.affecting_barriers.length === 0 ? (
        <p className="mt-4 text-muted">No recorded barrier lies on the direct path.</p>
      ) : (
        <ScrollTable
          label="Barriers on the direct path"
          caption="Barriers on the direct path"
          headings={["Barrier", "Severity", "For this traveler", "Repair"]}
          className="mt-4"
          tableClassName="min-w-[30rem]"
        >
          {analysis.affecting_barriers.map((barrier) => {
            const repair = network.repairs.find((item) => item.barrier_ids.includes(barrier.id));
            const isChosen = analysis.recommended_repair_ids.includes(repair?.id ?? "");
            return (
              <tr key={barrier.id}>
                <th scope="row" className={ROW_HEADING}>
                  {BARRIER_TYPE_LABELS[barrier.type as BarrierType] ?? "Steps"}
                  <span className="mt-1.5 block font-normal">
                    <Badge
                      label={barrier.verified ? "Verified" : "Unverified"}
                      tone={barrier.verified ? "success" : "warning"}
                    />
                  </span>
                </th>
                <td className={TD}>
                  <SeverityMeter severity={barrier.severity as Severity} />
                </td>
                <td className={`${TD} ${barrier.blocks_profile ? "text-blocked" : ""}`}>
                  {barrier.blocks_profile ? "Blocks the way" : "Does not block"}
                </td>
                <td className={`${TD} ${isChosen ? "font-bold text-accent" : ""}`}>
                  {repair
                    ? `${repairName(network, repair.id)}${isChosen ? ", recommended" : ""}`
                    : "None listed"}
                </td>
              </tr>
            );
          })}
        </ScrollTable>
      )}
    </section>
  );
}
