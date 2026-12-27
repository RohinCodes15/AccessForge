import { ChevronRight } from "lucide-react";
import { useState, type CSSProperties } from "react";
import { Badge } from "@/components/ui/Badge";
import { IconTile } from "@/components/ui/Icon";
import { StatePanel } from "@/components/ui/StatePanel";
import {
  BARRIER_TYPE_LABELS,
  severityLabel,
  verificationDisplay,
  type Barrier,
} from "@/lib/barriers";
import { BARRIER_DRAWINGS } from "@/lib/drawings";
import { EvidenceProvenanceList } from "./EvidenceProvenanceList";
import { SourceBadge } from "./SourceBadge";

type BarrierListProps = {
  readonly barriers: readonly Barrier[];
  readonly selectedId: string | null;
  readonly onSelect: (id: string) => void;
};

/** Rows shown at first and with each press: a large city has thousands. */
const PAGE_ROWS = 60;

export function BarrierList({ barriers, selectedId, onSelect }: BarrierListProps) {
  const [limit, setLimit] = useState(PAGE_ROWS);
  const left = barriers.length - limit;
  if (barriers.length === 0) {
    return (
      <StatePanel kind="empty" isBare headingLevel="h3" title="No barriers match these filters.">
        Try another type or status.
      </StatePanel>
    );
  }
  return (
    <>
      <ul className="space-y-1">
        {barriers.slice(0, limit).map((barrier, index) => (
          <BarrierRow
            key={barrier.id}
            index={index % PAGE_ROWS}
            barrier={barrier}
            isSelected={barrier.id === selectedId}
            onSelect={onSelect}
          />
        ))}
      </ul>
      {left > 0 ? (
        <button
          type="button"
          className="af-button-secondary mt-4 w-full"
          onClick={() => setLimit(limit + PAGE_ROWS)}
        >
          List {Math.min(left, PAGE_ROWS)} more of {left.toLocaleString("en-US")} left
        </button>
      ) : null}
    </>
  );
}

// Rows rise in one after another; the cap keeps a long list from making anyone wait.
const STAGGER_MAX_ROWS = 8;

function BarrierRow({
  index,
  barrier,
  isSelected,
  onSelect,
}: {
  readonly index: number;
  readonly barrier: Barrier;
  readonly isSelected: boolean;
  readonly onSelect: (id: string) => void;
}) {
  const state = verificationDisplay(barrier.state);
  return (
    <li
      data-selected={isSelected || undefined}
      style={{ "--i": Math.min(index, STAGGER_MAX_ROWS) } as CSSProperties}
      className="af-row af-rise flex gap-3.5 p-3"
    >
      <IconTile drawing={BARRIER_DRAWINGS[barrier.type]} tone="text-blocked" />
      <div className="min-w-0 flex-1">
        <p className="font-bold text-ink">{BARRIER_TYPE_LABELS[barrier.type]}</p>
        <h3 className="text-small break-words text-muted">{barrier.name}</h3>
        <p className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-caption text-muted">
          <Badge label={state.label} symbol={state.symbol} tone={state.tone} />
          {barrier.dataKind ? null : <Badge label="Fictional sample" />}
          <SourceBadge source={barrier.source} className="text-caption" />
          {barrier.severity === null ? null : <span>{severityLabel(barrier.severity)}</span>}
          {barrier.equityScore === undefined ? null : (
            <span>Modeled equity score {barrier.equityScore.toFixed(2)}</span>
          )}
        </p>
        {barrier.dataKind ? <ReportFacts barrier={barrier} /> : null}
      </div>
      {/* Covers the whole row, except the evidence, which sits above it. */}
      <button
        type="button"
        aria-pressed={isSelected}
        onClick={() => onSelect(barrier.id)}
        className="flex size-6 shrink-0 items-center justify-center self-center rounded-full text-muted after:absolute after:inset-0 after:rounded-control"
      >
        <ChevronRight aria-hidden="true" className="size-5" />
        <span className="sr-only">View details for {barrier.name}</span>
      </button>
    </li>
  );
}

// Reports keep their full text in the list, so the list stays equivalent to the map and details.
function ReportFacts({ barrier }: { readonly barrier: Barrier }) {
  return (
    <div className="mt-1.5 text-caption break-words text-muted">
      <p>{barrier.locationDescription}</p>
      {barrier.dataKind === "report" ? (
        <p className="mt-1 line-clamp-2 text-small whitespace-pre-wrap text-ink">
          {barrier.description}
        </p>
      ) : null}
      <details className="relative z-10 w-fit max-w-full">
        <summary className="af-link inline-flex min-h-7 cursor-pointer items-center">
          Evidence provenance
        </summary>
        {barrier.dataKind === "imported" ? (
          <p className="mt-1 text-ink">{barrier.description}</p>
        ) : null}
        <p className="mt-1">
          {barrier.dataKind === "report" ? "Submitted " : "Recorded "}
          <time dateTime={barrier.reportedOn}>{barrier.reportedOn}</time>
        </p>
        <EvidenceProvenanceList evidence={barrier.evidence ?? []} />
      </details>
    </div>
  );
}
