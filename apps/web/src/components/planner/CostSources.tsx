import type { Network } from "@/lib/planning-api";

/** The published prices behind a network's repair costs, each named once. */
export function CostSources({ repairs }: { readonly repairs: Network["repairs"] }) {
  // One document prices several items, so only the name tells its entries apart.
  const sources = [
    ...new Map(
      repairs.flatMap((repair) =>
        (repair.cost_sources ?? []).map(
          (source) => [`${source.tier} ${source.url} ${source.name}`, source] as const,
        ),
      ),
    ),
  ];
  if (!sources.length) return null;
  return (
    <div className="mt-4 text-small text-muted">
      <p>Costs are modeled from published prices:</p>
      <ul className="mt-1 list-disc space-y-1 pl-5 marker:text-control">
        {sources.map(([key, { url, tier, name }]) => (
          <li key={key}>
            <a className="af-link" href={url}>
              {name}
            </a>{" "}
            ({tier} estimate)
          </li>
        ))}
      </ul>
    </div>
  );
}
