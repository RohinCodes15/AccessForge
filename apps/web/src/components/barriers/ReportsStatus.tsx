import { RotateCw } from "lucide-react";
import Link from "next/link";
import { SkeletonRows } from "@/components/ui/Skeleton";
import { StatePanel } from "@/components/ui/StatePanel";
import { Tooltip } from "@/components/ui/Tooltip";
import { REPORT_HREF } from "@/lib/navigation";

/** What stands in for the list until there are reports to show. */
export function ReportsPlaceholder({
  error,
  onRetry,
}: {
  /** Set when the first load failed; null while it is still on its way, or when it came back empty. */
  readonly error: string | null;
  readonly onRetry: () => void;
}) {
  if (error === null) return <SkeletonRows label="Loading reports…" />;
  return (
    <StatePanel
      kind="error"
      isBare
      headingLevel="h3"
      title="Reports are not loading"
      retryLabel="Retry reports"
      onRetry={onRetry}
    >
      {error}
    </StatePanel>
  );
}

export function NoReportsYet() {
  return (
    <StatePanel
      kind="empty"
      isBare
      headingLevel="h3"
      title="Nobody has reported a barrier yet"
      action={
        <>
          <Link href={REPORT_HREF} className="af-button-primary">
            Report the first one
          </Link>
          <Link href="/city/fremont" className="af-button-secondary">
            See barriers from open data
          </Link>
        </>
      }
    >
      Reports appear here and on the map as soon as they are sent.
    </StatePanel>
  );
}

export function RefreshReports({
  isRefreshing,
  onRefresh,
}: {
  readonly isRefreshing: boolean;
  readonly onRefresh: () => void;
}) {
  return (
    <Tooltip text="Refresh reports" side="left">
      {() => (
        <button
          type="button"
          aria-label="Refresh reports"
          className="af-icon-button size-11"
          disabled={isRefreshing}
          onClick={onRefresh}
        >
          <RotateCw
            aria-hidden="true"
            className={`size-5 ${isRefreshing ? "motion-safe:animate-spin" : ""}`}
          />
        </button>
      )}
    </Tooltip>
  );
}

/** Short messages about reports that are already on screen. */
export function ReportsNotes({
  isRefreshing,
  staleError,
  isDetailLoading,
  detailError,
  onReload,
}: {
  readonly isRefreshing: boolean;
  /** Why the newest refresh failed, while older reports are still shown. */
  readonly staleError: string;
  readonly isDetailLoading: boolean;
  readonly detailError: string;
  readonly onReload: () => void;
}) {
  return (
    <div className="space-y-2 text-small empty:hidden">
      {isRefreshing ? (
        <p role="status" className="sr-only">
          Refreshing reports…
        </p>
      ) : null}
      {staleError ? (
        <>
          <p role="status" className="text-muted">
            Showing previously loaded reports; statuses may be out of date.
          </p>
          <Failure message={staleError} retryLabel="Retry reports" onRetry={onReload} />
        </>
      ) : null}
      {isDetailLoading ? <SkeletonRows label="Loading report details…" rows={1} /> : null}
      {detailError ? (
        <Failure message={detailError} retryLabel="Retry report details" onRetry={onReload} />
      ) : null}
    </div>
  );
}

function Failure({
  message,
  retryLabel,
  onRetry,
}: {
  readonly message: string;
  readonly retryLabel: string;
  readonly onRetry: () => void;
}) {
  return (
    <div role="alert" className="rounded-control bg-blocked-soft px-4 py-3 text-blocked">
      <p className="font-semibold">{message}</p>
      <button
        type="button"
        className="min-h-11 font-bold underline underline-offset-4"
        onClick={onRetry}
      >
        {retryLabel}
      </button>
    </div>
  );
}
