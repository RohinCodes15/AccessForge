import type { ReactNode } from "react";

/** A shimmering placeholder. The label is announced to screen readers but not drawn. */
export function Skeleton({
  label,
  className = "h-24 rounded-control",
  children,
}: {
  readonly label: string;
  /** Size and shape of the placeholder. */
  readonly className?: string;
  /** Outlines of what is coming, drawn under the shimmer. */
  readonly children?: ReactNode;
}) {
  return (
    <div role="status" className={className}>
      <span className="sr-only">{label}</span>
      <div aria-hidden="true" className="af-skeleton size-full rounded-[inherit]">
        {children}
      </div>
    </div>
  );
}

/** Placeholder rows for a list or table that is on its way. */
export function SkeletonRows({
  label,
  rows = 4,
}: {
  readonly label: string;
  readonly rows?: number;
}) {
  return (
    <div role="status" className="space-y-3">
      <span className="sr-only">{label}</span>
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} aria-hidden="true" className="af-skeleton h-14 rounded-control" />
      ))}
    </div>
  );
}
