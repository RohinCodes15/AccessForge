"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Badge } from "@/components/ui/Badge";
import { ConfettiBurst } from "@/components/ui/ConfettiBurst";
import { IconTile } from "@/components/ui/Icon";
import { Skeleton, SkeletonRows } from "@/components/ui/Skeleton";
import { StatePanel } from "@/components/ui/StatePanel";
import { SAMPLE_LANDMARKS, SAMPLE_TRIPS } from "@/lib/sample-trips";
import { PURPOSES, tripLabel, tripLink, type Catalog, type Trip } from "@/lib/trips-api";
import { NominateTrip, type TripDraft } from "./NominateTrip";
import { useRead } from "./use-trip-requests";

const ROW_LAMPS = 5;

export function TripBoard() {
  const { data, meta, error, reload } = useRead<Catalog>("");
  const [savedId, setSavedId] = useState("");
  const [page, setPage] = useState(1);
  return (
    <div className="space-y-8">
      {savedId ? <Saved id={savedId} /> : null}
      {!data && !error ? (
        <Skeleton label="Loading community trips…" className="h-160 rounded-card" />
      ) : error ? (
        <ExampleBoard />
      ) : !Array.isArray(data?.landmarks) || !Array.isArray(data.trips) || !meta?.limit ? (
        <StatePanel kind="error" title="The trips did not load" onRetry={reload}>
          The trip catalog could not be read.
        </StatePanel>
      ) : !data.landmarks.length && !data.trips.length ? (
        // No pilot landmarks are loaded yet, so nothing can be nominated: show examples.
        <ExampleBoard />
      ) : (
        <>
          <NominateTrip
            landmarks={data.landmarks}
            onSaved={(id) => {
              setSavedId(id);
              setPage(1);
              reload();
            }}
          />
          <section aria-labelledby="saved-trips" className="pt-8">
            <h2 id="saved-trips" className="af-h2">
              Saved community trips
            </h2>
            {page === 1 ? (
              <TripList
                trips={data.trips}
                page={1}
                total={meta.total}
                limit={meta.limit}
                onPage={setPage}
              />
            ) : (
              <LaterPage key={page} page={page} onPage={setPage} />
            )}
          </section>
        </>
      )}
    </div>
  );
}

/** The nomination went through. Takes the focus, because the form starts over. */
function Saved({ id }: { readonly id: string }) {
  const linkRef = useRef<HTMLAnchorElement>(null);
  useEffect(() => linkRef.current?.focus(), [id]);
  return (
    <div
      key={id}
      role="status"
      className="af-card af-spring-in flex flex-wrap items-center justify-between gap-4 p-5 sm:px-8"
    >
      <ConfettiBurst key={id} />
      <p className="af-h3">Trip saved.</p>
      <Link ref={linkRef} href={tripLink(id)} className="af-button-secondary">
        View saved trip
      </Link>
    </div>
  );
}

function LaterPage({
  page,
  onPage,
}: {
  readonly page: number;
  readonly onPage: (page: number) => void;
}) {
  const { data, meta, error, reload } = useRead<Catalog>(`?page=${page}`);
  if (!data && !error)
    return (
      <div className="mt-6">
        <SkeletonRows label="Loading saved trips…" />
      </div>
    );
  if (error || !Array.isArray(data?.trips) || !meta?.limit)
    return (
      <StatePanel
        kind="error"
        title="This page of trips did not load"
        headingLevel="h3"
        onRetry={reload}
        className="mt-6"
      >
        {error ?? "Saved trips could not be read."}
      </StatePanel>
    );
  return (
    <TripList
      trips={data.trips}
      page={page}
      total={meta.total}
      limit={meta.limit}
      onPage={onPage}
    />
  );
}

function TripList({
  trips,
  page,
  total,
  limit,
  onPage,
}: {
  readonly trips: readonly Trip[];
  readonly page: number;
  readonly total: number;
  readonly limit: number;
  readonly onPage: (page: number) => void;
}) {
  const pages = Math.ceil(total / limit);
  return (
    <>
      <p className="mt-2 text-muted" role="status">
        {total} saved {total === 1 ? "trip" : "trips"}
        {pages > 1 ? `, page ${page} of ${pages}` : ""}
      </p>
      {trips.length ? (
        <ul className="mt-5">
          {trips.map((trip, index) => (
            <TripRow key={trip.id} trip={trip} index={index}>
              <Link href={tripLink(trip.id)} className="after:absolute after:inset-0">
                {tripLabel(trip)}
              </Link>
            </TripRow>
          ))}
        </ul>
      ) : (
        <StatePanel
          kind="empty"
          title={total ? "This page has no trips" : "No trips saved yet"}
          headingLevel="h3"
          className="mt-6"
        >
          {total
            ? "Go back a page to see the saved trips."
            : "Nominate the first trip between two landmarks."}
        </StatePanel>
      )}
      {pages > 1 || page > 1 ? (
        <nav aria-label="Saved trip pages" className="mt-6 flex flex-wrap gap-3">
          <button
            type="button"
            className="af-button-secondary"
            disabled={page === 1}
            onClick={() => onPage(page - 1)}
          >
            Previous trips
          </button>
          <button
            type="button"
            className="af-button-secondary"
            disabled={page >= pages}
            onClick={() => onPage(page + 1)}
          >
            Next trips
          </button>
        </nav>
      ) : null}
    </>
  );
}

/** One trip. Its lamps come on along the way when it is pointed at. */
function TripRow({
  trip,
  index,
  children,
}: {
  readonly trip: Trip;
  readonly index: number;
  /** The trip's name, as a link or a button that covers the row. */
  readonly children: React.ReactNode;
}) {
  const { drawing, tone, label } = PURPOSES[trip.purpose];
  return (
    <li
      style={{ "--i": index } as CSSProperties}
      className="af-unfold py-1.5 not-last:border-b not-last:border-line/60"
    >
      <div className="af-row group flex items-center gap-4 px-2 py-3.5 sm:gap-6 sm:px-5">
        <IconTile drawing={drawing} tone={tone} className="size-12 sm:size-14" />
        <div className="min-w-0 flex-1">
          <p className="af-h3 break-words">{children}</p>
          <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-muted">
            {label}
            {trip.field_nominated ? <Badge label="Field nomination" tone="info" /> : null}
          </p>
        </div>
        <span aria-hidden="true" className="relative hidden w-44 shrink-0 justify-between md:flex">
          <span className="absolute inset-x-1 top-1/2 h-0.5 -translate-y-1/2 bg-line" />
          {Array.from({ length: ROW_LAMPS }, (_, lamp) => (
            <span key={lamp} className="relative size-3 rounded-full bg-control">
              <span
                style={{ transitionDelay: `${lamp * 70}ms` }}
                className="absolute inset-0 rounded-full bg-lamp opacity-0 shadow-[0_0_14px_3px_rgb(255_185_59/0.55)] transition-opacity duration-200 group-focus-within:opacity-100 group-hover:opacity-100"
              />
            </span>
          ))}
        </span>
      </div>
    </li>
  );
}

const exampleDraft = (trip: (typeof SAMPLE_TRIPS)[number]): TripDraft => {
  const keyOf = (name: string) => SAMPLE_LANDMARKS.find((mark) => mark.name === name)?.key ?? "";
  return { start: keyOf(trip.start_name), end: keyOf(trip.end_name), purpose: trip.purpose };
};

/**
 * There is no live catalog: example trips instead of a dead end. They are titled as examples,
 * never as saved community trips, because nobody nominated them.
 */
function ExampleBoard() {
  const [example, setExample] = useState<TripDraft>();
  const [round, setRound] = useState(0);
  return (
    <>
      <NominateTrip
        key={round}
        landmarks={SAMPLE_LANDMARKS}
        onSaved={() => {}}
        isOffline
        example={example}
      />
      <section aria-labelledby="example-trips" className="pt-8">
        <h2 id="example-trips" className="af-h2">
          Example trips
        </h2>
        <p className="mt-2 max-w-[62ch] text-muted">
          Nobody has nominated these. Choose one to see it on the street above.
        </p>
        <p role="status" className="sr-only">
          {SAMPLE_TRIPS.length} example trips
        </p>
        <ul className="mt-5">
          {SAMPLE_TRIPS.map((trip, index) => (
            <TripRow key={trip.id} trip={trip} index={index}>
              <button
                type="button"
                onClick={() => {
                  setExample(exampleDraft(trip));
                  setRound((count) => count + 1);
                }}
                className="text-left after:absolute after:inset-0"
              >
                {tripLabel(trip)}
              </button>
            </TripRow>
          ))}
        </ul>
      </section>
    </>
  );
}
