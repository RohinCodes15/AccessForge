import { BARRIER_TYPE_ICONS, SOURCE_ICONS } from "@/lib/barrier-icons";
import type { BarrierSource, BarrierType } from "@/lib/barriers";

function StrokeIcon({
  paths,
  className,
}: {
  readonly paths: readonly string[];
  readonly className: string;
}) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className={`af-icon shrink-0 ${className}`}>
      {paths.map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  );
}

export function BarrierIcon({
  type,
  className = "size-5",
}: {
  readonly type: BarrierType;
  readonly className?: string;
}) {
  return <StrokeIcon paths={BARRIER_TYPE_ICONS[type]} className={className} />;
}

export function SourceIcon({
  source,
  className = "size-4",
}: {
  readonly source: BarrierSource;
  readonly className?: string;
}) {
  return <StrokeIcon paths={SOURCE_ICONS[source]} className={className} />;
}
