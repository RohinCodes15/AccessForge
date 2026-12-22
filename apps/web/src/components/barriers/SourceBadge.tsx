import { SourceIcon } from "@/components/ui/Icon";
import { SOURCE_CODES, SOURCE_LABELS, type BarrierSource } from "@/lib/barriers";
import { SOURCE_TONES } from "@/lib/tones";

// The same short code sits on the map marker, so a list row and its marker match without colour.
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
      <SourceIcon source={source} className={`size-5 ${SOURCE_TONES[source]}`} />
      <span
        aria-hidden="true"
        className={`rounded-full border border-current px-1.5 text-[0.6875rem] leading-4 font-bold ${SOURCE_TONES[source]}`}
      >
        {SOURCE_CODES[source]}
      </span>
      {SOURCE_LABELS[source]}
    </span>
  );
}
