"use client";

import { SlidersHorizontal } from "lucide-react";
import { Suspense, useMemo, useRef, useState, type ReactNode } from "react";
import { MapStage, STAGE_INSET, STAGE_QUERY } from "@/components/layout/MapStage";
import { Tabs, tabIds } from "@/components/ui/Segments";
import {
  NO_FILTER,
  filterBarriers,
  type Barrier,
  type BarrierFilter,
  type LngLat,
} from "@/lib/barriers";
import { useMediaQuery } from "@/lib/use-media-query";
import { BarrierDetails } from "./BarrierDetails";
import { BarrierFilters } from "./BarrierFilters";
import { BarrierList } from "./BarrierList";
import { BarrierMap } from "./BarrierMap";
import { LinkedReport } from "./LinkedReport";
import { MapKey, MarkerKey } from "./MapKey";
import { PlaceFilters } from "./PlaceFilters";
import { prefersReducedMotion } from "./use-map-instance";
import { usePlaceTypes } from "./use-place-types";

const FILTERS_ID = "barrier-filters";
/** Matches `.af-details` in styles/stage.css: from here the details sit beside the map. */
const SIDE_PANEL_QUERY = "(min-width: 80rem)";
/** Share of the window's height a full details sheet takes: `max-height` in the same rule. */
const SHEET_SHARE = 0.5;
const TABS = [
  { value: "barriers", label: "Barriers" },
  { value: "places", label: "Places" },
  { value: "key", label: "Map key" },
] as const;
type PanelTab = (typeof TABS)[number]["value"];

type Remote = {
  readonly filter: BarrierFilter;
  readonly onFilter: (filter: BarrierFilter) => void;
  readonly onSelect: (id: string) => void;
  readonly onClose: () => void;
  readonly detail: Barrier | null;
  readonly selectedId: string | null;
  readonly detailActions?: ReactNode;
};

// One filter and one selection drive both the map and the list, so they always show the same data.
// The map fills the window with a panel docked on it; on small screens the panel comes up under
// the map. The selected barrier opens beside the map, or in a bottom sheet when there is no room.
export function BarrierExplorer({
  barriers,
  remote,
  header,
  status,
  hasFilters = true,
  tools,
  notes,
  footer,
  places,
  noun = "sample barriers.",
  isInPage,
  center,
}: {
  readonly barriers: readonly Barrier[];
  readonly remote?: Remote;
  /** The page's name and what chooses the data. */
  readonly header: ReactNode;
  /** Shown instead of the list while there is nothing to list yet: loading, or an error. */
  readonly status?: ReactNode;
  /** Off when there is nothing at all to filter. */
  readonly hasFilters?: boolean;
  /** Buttons beside the number of results. */
  readonly tools?: ReactNode;
  /** Messages above the list. */
  readonly notes?: ReactNode;
  /** Pagination or other controls under the results. */
  readonly footer?: ReactNode;
  /** Public places worth naming, under the place switches. */
  readonly places?: ReactNode;
  /** What `barriers` are, ending the "Showing x of y" line. */
  readonly noun?: string;
  /** Comes after other parts of its page, which then scrolls past the map. */
  readonly isInPage?: boolean;
  readonly center?: LngLat;
}) {
  const [localFilter, setFilter] = useState<BarrierFilter>(NO_FILTER);
  const filter = remote?.filter ?? localFilter;
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [tab, setTab] = useState<PanelTab>("barriers");
  const placeTypes = usePlaceTypes();
  const isDocked = useMediaQuery(STAGE_QUERY);
  // How much of the map the details sheet covers, so the camera centres the barrier above it.
  const [sheetPx, setSheetPx] = useState(0);
  const inset = useMemo(() => {
    if (isDocked) return { ...STAGE_INSET.docked, bottom: sheetPx };
    // With a sheet open the map stands at the top of the window, under the site bar.
    const top = sheetPx > 0 ? STAGE_INSET.docked.top : STAGE_INSET.stacked.top;
    return { ...STAGE_INSET.stacked, top, bottom: sheetPx };
  }, [isDocked, sheetPx]);
  // Stable identity while the filter is unchanged, so the map keeps its markers (and focus).
  const visible = useMemo(() => filterBarriers(barriers, filter), [barriers, filter]);
  const selected =
    visible.find((barrier) => barrier.id === (remote ? remote.selectedId : selectedId)) ?? null;
  const remoteDetail = selected && remote?.detail?.id === selected.id ? remote.detail : null;

  const mapRef = useRef<HTMLElement>(null);
  const openerRef = useRef<Element | null>(null);

  function select(id: string) {
    openerRef.current = document.activeElement;
    setSelectedId(id);
    remote?.onSelect(id);
    const map = mapRef.current;
    if (!map || window.matchMedia?.(SIDE_PANEL_QUERY).matches) return;
    // The sheet covers the lower half of the screen, so bring the map into the upper half.
    setSheetPx(Math.max(0, map.offsetHeight - window.innerHeight * SHEET_SHARE));
    map.scrollIntoView?.({ behavior: prefersReducedMotion() ? "auto" : "smooth" });
  }
  function close() {
    setSheetPx(0);
    // A report opened by a link has no opener, so its row in the list takes the focus.
    const opener =
      openerRef.current === document.body
        ? document.querySelector("[data-selected] [aria-pressed]")
        : openerRef.current;
    if (opener instanceof HTMLElement) opener.focus();
    setSelectedId(null);
    remote?.onClose();
  }
  return (
    <MapStage
      header={header}
      mapLabelId="barrier-map-heading"
      mapRef={mapRef}
      // Here rather than on the panel: focus stays on the marker or row that opened it.
      onKeyDown={(event) => {
        if (selected && event.key === "Escape") close();
      }}
      map={
        <>
          <h2 id="barrier-map-heading" className="sr-only">
            Map
          </h2>
          <BarrierMap
            barriers={visible}
            selectedId={selected?.id ?? null}
            onSelect={select}
            className="h-full"
            placeTypes={placeTypes}
            inset={inset}
            isFlyover
            isInPage={isInPage}
            center={center}
          />
        </>
      }
      details={
        <BarrierDetails barrier={remote ? remoteDetail : selected} onClose={close}>
          {remote?.detailActions}
        </BarrierDetails>
      }
    >
      <Tabs
        label="What the map shows"
        idPrefix="map"
        segments={TABS}
        value={tab}
        onChange={setTab}
        className="shrink-0 lg:mx-5"
      />
      <TabPanel tab="barriers" selected={tab}>
        <Results
          summary={`Showing ${visible.length} of ${barriers.length} ${remote ? "reports on this page." : noun}`}
          tools={tools}
          filters={
            hasFilters ? (
              <BarrierFilters filter={filter} onChange={remote?.onFilter ?? setFilter} />
            ) : null
          }
        >
          {remote ? (
            <Suspense>
              <LinkedReport onOpen={select} />
            </Suspense>
          ) : null}
          {notes}
          {status ?? (
            <BarrierList barriers={visible} selectedId={selected?.id ?? null} onSelect={select} />
          )}
        </Results>
        {footer}
      </TabPanel>
      <TabPanel tab="places" selected={tab}>
        <PlaceFilters {...placeTypes} />
        {places}
      </TabPanel>
      <TabPanel tab="key" selected={tab}>
        <MarkerKey />
        <div className="af-divider mt-6 border-t pt-6">
          <MapKey showsReach />
        </div>
      </TabPanel>
    </MapStage>
  );
}

function TabPanel({
  tab,
  selected,
  children,
}: {
  readonly tab: PanelTab;
  readonly selected: PanelTab;
  readonly children: ReactNode;
}) {
  const ids = tabIds("map", tab);
  return (
    <div
      role="tabpanel"
      id={ids.panel}
      aria-labelledby={ids.tab}
      hidden={tab !== selected}
      // Scrolls on its own beside the map, so the keyboard has to be able to reach it.
      tabIndex={0}
      className="af-fade relative min-h-0 flex-1 pt-5 -outline-offset-4 lg:overflow-y-auto lg:px-5 lg:pb-12 lg:mask-b-from-[calc(100%-3rem)]"
    >
      {children}
    </div>
  );
}

function Results({
  summary,
  tools,
  filters,
  children,
}: {
  readonly summary: string;
  readonly tools?: ReactNode;
  readonly filters: ReactNode;
  readonly children: ReactNode;
}) {
  // On small screens people can fold the filters away to bring the results closer.
  const [isFiltersOpen, setIsFiltersOpen] = useState(true);
  return (
    <>
      <div className="flex min-h-11 items-center gap-2 lg:min-h-0">
        <p role="status" className="flex-1 text-small font-bold text-ink">
          {summary}
        </p>
        {tools}
        {filters ? (
          <button
            type="button"
            className="af-button-secondary min-h-11 px-4 text-small lg:hidden"
            aria-expanded={isFiltersOpen}
            aria-controls={FILTERS_ID}
            onClick={() => setIsFiltersOpen((open) => !open)}
          >
            <SlidersHorizontal aria-hidden="true" className="size-4" />
            Filters
          </button>
        ) : null}
      </div>
      {filters ? (
        <div id={FILTERS_ID} className={`${isFiltersOpen ? "block" : "hidden"} mt-3 lg:block`}>
          {filters}
        </div>
      ) : null}
      <section aria-labelledby="barrier-list-heading" className="mt-4 lg:-mx-3">
        <h2 id="barrier-list-heading" className="sr-only">
          List of barriers
        </h2>
        {children}
      </section>
    </>
  );
}
