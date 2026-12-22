import {
  DATASET_LABELS,
  PILOT_DATASET,
  barriersAsOfText,
  isCityDataset,
  type Dataset,
  type Plan,
} from "@/lib/planning-api";

/** Where the chosen network comes from and how far its numbers can be trusted. */
export function DatasetNotice({
  dataset,
  plan,
}: {
  readonly dataset: Dataset;
  readonly plan: Plan | null;
}) {
  const isFremont = dataset === PILOT_DATASET || dataset === "city:fremont";
  const asOf = plan?.dataset === dataset ? barriersAsOfText(plan) : null;
  return (
    <aside aria-labelledby="synthetic-heading" className="text-small text-muted">
      {isCityDataset(dataset) ? (
        <>
          <h3 id="synthetic-heading" className="font-semibold text-ink">
            {dataset === PILOT_DATASET
              ? "Real Fremont streets, unverified barriers"
              : DATASET_LABELS[dataset]}
          </h3>
          <p className="mt-1">
            Modeled repair cost estimates in USD.
            {asOf ? ` ${asOf}` : ""}
            {asOf && isFremont
              ? " New reports and review decisions are added automatically; the plan can take a few minutes to update."
              : ""}
          </p>
          {/* Full provenance stays one click away; the visible line keeps the key caveats. */}
          <details className="mt-1">
            <summary className="af-link inline-flex min-h-11 cursor-pointer items-center">
              Data details
            </summary>
            <p className="max-w-[78ch]">
              The network, homes, and destinations come from OpenStreetMap and the 2020 Census.
              Barriers come from two places: raised curbs mapped in OpenStreetMap, which nobody has
              checked on site, and community reports. A reported barrier with severity 3 or higher,
              of any type, is treated as blocking wheelchair users; milder reports stay on the map
              but do not change routes. A barrier more than 15 m from the mapped walking network is
              left out. Budgets use typical modeled repair costs in USD. Results are modeled
              estimates, not inspections, compliance findings, or safe routes.
            </p>
          </details>
        </>
      ) : (
        <>
          <h3 id="synthetic-heading" className="font-semibold text-ink">
            Synthetic demonstration, not Fremont data
          </h3>
          <p className="mt-1 max-w-[78ch]">
            These networks, barriers, and costs are generated for demonstration. Costs are abstract
            cost units, not dollars. Results are modeled estimates from the AccessForge engine, not
            inspections, compliance findings, or safe routes.
          </p>
        </>
      )}
    </aside>
  );
}
