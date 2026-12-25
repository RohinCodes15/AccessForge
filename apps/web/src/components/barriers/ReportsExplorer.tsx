"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useEffectEvent, useState, type ReactNode } from "react";
import { KineticTitle } from "@/components/ui/KineticTitle";
import { Notice } from "@/components/ui/Notice";
import { InlineChoiceChips } from "@/components/ui/Chips";
import { Lifecycle } from "@/components/ui/Lifecycle";
import { ALL, NO_FILTER, type Barrier, type BarrierFilter } from "@/lib/barriers";
import { findNavItem } from "@/lib/navigation";
import { fetchReport, fetchReports, PAGE_SIZE, reportBarrier } from "@/lib/reports-api";
import { SAMPLE_BARRIERS, SAMPLE_DATA_NOTICE } from "@/lib/sample-barriers";
import { BARRIER_FACTS_ID } from "./BarrierDetails";
import { BarrierExplorer } from "./BarrierExplorer";
import { NoReportsYet, RefreshReports, ReportsNotes, ReportsPlaceholder } from "./ReportsStatus";

const PAGE = findNavItem("/barriers");
const MAX_PAGE = 10_000;
const DATA_SOURCES = [
  { value: "reports", label: "Submitted reports" },
  { value: "demo", label: "Fictional demo data" },
] as const;
type DataSource = (typeof DATA_SOURCES)[number]["value"];

export function ReportsExplorer() {
  const [source, setSource] = useState<DataSource>("reports");
  const header = (
    <>
      <h1 className="af-stage-title">
        <KineticTitle text={PAGE.label} />
      </h1>
      <p className="mt-2 text-small text-muted">{PAGE.description}</p>
      <div className="mt-3 flex flex-wrap gap-1.5">
        <InlineChoiceChips
          legend="Data source"
          options={DATA_SOURCES}
          value={source}
          onChange={setSource}
          chipClassName="min-h-10 px-3 text-caption"
        />
      </div>
    </>
  );
  return source === "demo" ? (
    <BarrierExplorer
      barriers={SAMPLE_BARRIERS}
      header={
        <>
          {header}
          <Notice label="Sample data notice" tone="warning" className="mt-3 p-3">
            Fictional sample data. {SAMPLE_DATA_NOTICE}
          </Notice>
        </>
      }
    />
  ) : (
    <LiveReports header={header} />
  );
}

type ReportsResult = { readonly barriers: readonly Barrier[]; readonly total: number };

export function LiveReports({
  initialFilter = NO_FILTER,
  review,
  header,
  isInPage,
  hasStages,
}: {
  readonly initialFilter?: BarrierFilter;
  /** Reviewer-only controls for the selected report; `reload` refreshes the queue. */
  readonly review?: (report: Barrier, reload: () => void) => ReactNode;
  /** The page's name and controls. */
  readonly header: ReactNode;
  /** Comes after other parts of its page, which then scrolls past the map. */
  readonly isInPage?: boolean;
  /** Shows the stage of the selected report over the list, and lists reports by stage. */
  readonly hasStages?: boolean;
}) {
  const [filter, setFilter] = useState<BarrierFilter>(initialFilter);
  const [page, setPage] = useState(1);
  const [retry, setRetry] = useState(0);
  const [result, setResult] = useState<ReportsResult | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState<string | null>(null);
  const [detail, setDetail] = useState<Barrier | null>(null);
  const [detailError, setDetailError] = useState("");
  const [detailLoading, setDetailLoading] = useState(false);
  const receiveReports = useEffectEvent((barriers: readonly Barrier[], total: number) => {
    setResult({ barriers, total });
    setRefreshing(false);
    if (selected && !barriers.some((barrier) => barrier.id === selected)) {
      setSelected(null);
      setDetail(null);
      setDetailLoading(false);
    }
  });
  useEffect(() => {
    const controller = new AbortController();
    fetchReports(filter, page, controller.signal)
      .then((response) => {
        if (!controller.signal.aborted)
          receiveReports(response.data.map(reportBarrier), response.meta.total);
      })
      .catch((failure: unknown) => {
        if (!controller.signal.aborted) {
          setRefreshing(false);
          setError(failure instanceof Error ? failure.message : "Could not load reports.");
        }
      });
    return () => controller.abort();
  }, [filter, page, retry]);
  useEffect(() => {
    if (!selected) return;
    const controller = new AbortController();
    fetchReport(selected, controller.signal)
      .then((response) => {
        if (!controller.signal.aborted) {
          setDetail(reportBarrier(response.data));
          setDetailLoading(false);
        }
      })
      .catch((failure: unknown) => {
        if (!controller.signal.aborted) {
          setDetailError(failure instanceof Error ? failure.message : "Could not load report.");
          setDetailLoading(false);
        }
      });
    return () => controller.abort();
  }, [selected, retry]);
  function change(filter: BarrierFilter, nextPage = 1) {
    setFilter(filter);
    setPage(nextPage);
    setResult(null);
    setError("");
    clearSelection();
  }
  function clearSelection() {
    setSelected(null);
    setDetail(null);
    setDetailLoading(false);
    setDetailError("");
  }
  function select(id: string) {
    setDetail(null);
    setDetailError("");
    setDetailLoading(true);
    setSelected(id);
    if (id === selected) setRetry((value) => value + 1);
  }
  function reload() {
    setError("");
    setDetailError("");
    setRefreshing(true);
    setDetail(null);
    if (selected) setDetailLoading(true);
    setRetry((value) => value + 1);
  }
  const refreshOnFocus = useEffectEvent(() => reload());
  useEffect(() => {
    const refresh = () => refreshOnFocus();
    window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
  }, []);
  const hasNoReports = result?.total === 0 && filter.type === ALL && filter.state === ALL;
  return (
    <BarrierExplorer
      barriers={result?.barriers ?? []}
      remote={{
        filter,
        onFilter: change,
        onSelect: select,
        onClose: clearSelection,
        detail,
        selectedId: selected,
        detailActions: detail && review ? review(detail, reload) : undefined,
      }}
      header={
        hasStages ? (
          <>
            {header}
            <div className="mt-4">
              <Lifecycle
                current={(detail ?? result?.barriers.find(({ id }) => id === selected))?.state}
                filter={filter.state}
                onFilter={(state) => change({ ...filter, state })}
                // Always a button, so the token moves on from where it is while a report loads.
                onOpen={() => document.getElementById(BARRIER_FACTS_ID)?.focus()}
              />
            </div>
          </>
        ) : (
          header
        )
      }
      isInPage={isInPage}
      status={
        hasNoReports ? (
          <NoReportsYet />
        ) : result ? undefined : (
          <ReportsPlaceholder error={error || null} onRetry={reload} />
        )
      }
      hasFilters={!hasNoReports}
      tools={<RefreshReports isRefreshing={refreshing} onRefresh={reload} />}
      notes={
        <ReportsNotes
          isRefreshing={refreshing}
          staleError={result ? error : ""}
          isDetailLoading={detailLoading}
          detailError={detailError}
          onReload={reload}
        />
      }
      footer={
        <nav
          aria-label="Report pages"
          className="af-divider mt-4 flex items-center justify-between gap-2 border-t pt-4"
        >
          <button
            type="button"
            className="af-icon-button"
            disabled={!result || page === 1}
            onClick={() => change(filter, page - 1)}
          >
            <ChevronLeft aria-hidden="true" className="size-5" />
            <span className="sr-only">Previous page</span>
          </button>
          <p role="status" className="text-center text-small text-muted">
            Page {page}. {result ? `${result.total} reports match.` : "Results unavailable."}
          </p>
          <button
            type="button"
            className="af-icon-button"
            disabled={!result || page * PAGE_SIZE >= result.total || page >= MAX_PAGE}
            onClick={() => change(filter, page + 1)}
          >
            <ChevronRight aria-hidden="true" className="size-5" />
            <span className="sr-only">Next page</span>
          </button>
        </nav>
      }
    />
  );
}
