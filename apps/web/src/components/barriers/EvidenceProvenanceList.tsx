import type { ReactNode } from "react";
import { SOURCE_LABELS, type EvidenceProvenance } from "@/lib/barriers";

function Fact({ term, children }: { readonly term: string; readonly children: ReactNode }) {
  return (
    <div className="grid grid-cols-[8.5rem_1fr] gap-3 py-1.5">
      <dt className="text-muted">{term}</dt>
      <dd>{children}</dd>
    </div>
  );
}

export function EvidenceProvenanceList({
  evidence,
}: {
  readonly evidence: readonly EvidenceProvenance[];
}) {
  return (
    <div className="mt-5 text-caption wrap-anywhere text-ink">
      <p className="text-small font-bold">Evidence provenance</p>
      {evidence.length ? (
        <ul className="mt-1 space-y-3" aria-label="Evidence provenance">
          {evidence.map((record, index) => (
            <li key={`${record.source_ref}-${index}`}>
              <dl className="divide-y divide-ink/10">
                <Fact term="Source">{SOURCE_LABELS[record.source]}</Fact>
                <Fact term="Source reference">{record.source_ref}</Fact>
                <Fact term="Source version">{record.source_version ?? "Not supplied"}</Fact>
                <Fact term="Observed">
                  <time dateTime={record.observed_at}>{record.observed_at}</time>
                </Fact>
                <Fact term="Recorded">
                  <time dateTime={record.recorded_at}>{record.recorded_at}</time>
                </Fact>
              </dl>
              {record.source === "community_report" ? (
                <p className="mt-1 text-muted">
                  Observation time records submission receipt, not a verified site visit.
                </p>
              ) : null}
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-1 text-muted">No evidence provenance was supplied.</p>
      )}
    </div>
  );
}
