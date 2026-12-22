import { SOURCE_CODES, SOURCE_LABELS, type BarrierSource } from "@/lib/barriers";

// The same short code sits on the map marker, so a list row and its pin match without colour.
export function SourceBadge({ source }: { readonly source: BarrierSource }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-xs leading-5 font-bold text-ink">
      <span aria-hidden="true" className="rounded border border-ink px-1 leading-4">
        {SOURCE_CODES[source]}
      </span>
      {SOURCE_LABELS[source]}
    </span>
  );
}
