import { SourceIcon } from "@/components/ui/Icon";
import { SOURCE_LABELS, type BarrierSource } from "@/lib/barriers";

// The same picture sits on the map marker, so a list row and its marker match without colour.
export function SourceBadge({
  source,
  className = "text-small",
}: {
  readonly source: BarrierSource;
  /** Text size. */
  readonly className?: string;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 leading-5 font-semibold text-ink ${className}`}
    >
      <SourceIcon source={source} className="size-6" />
      {SOURCE_LABELS[source]}
    </span>
  );
}
