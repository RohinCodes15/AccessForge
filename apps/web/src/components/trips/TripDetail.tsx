"use client";

import { CircleCheck, CircleX } from "lucide-react";
import Link from "next/link";
import { RouteRide } from "@/components/routing/RouteRide";
import { TripLanes } from "@/components/routing/TripLanes";
import { Badge } from "@/components/ui/Badge";
import { IconTile } from "@/components/ui/Icon";
import { Skeleton } from "@/components/ui/Skeleton";
import { StatePanel } from "@/components/ui/StatePanel";
import { isReportId } from "@/lib/reports-api";
import {
  EVIDENCE_KINDS,
  PURPOSES,
  tripLabel,
  type Evidence,
  type TripAnalysis,
  type TripDetail as Detail,
} from "@/lib/trips-api";
import { TripStreet } from "./TripStreet";
import { laneRepaired, laneToday } from "./unlock-lanes";
import { useRead } from "./use-trip-requests";

export function TripDetail({ id }: { readonly id: string }) {
  const { data, error, reload } = useRead<Detail>(`/${id}`);
  if (error)
    return (
      <StatePanel kind="error" title="This trip did not load" onRetry={reload}>
        {error}
      </StatePanel>
    );
  if (!data) return <Skeleton label="Loading nominated trip…" className="h-128 rounded-card" />;
  if (data.id !== id)
    return (
      <StatePanel kind="error" title="This trip did not load" onRetry={reload}>
        Could not match this trip to its record.
      </StatePanel>
    );
  const { label, drawing, tone } = PURPOSES[data.purpose];
  return (
    <div className="space-y-12 sm:space-y-16">
      <section className="af-card overflow-hidden">
        {/* It always arrives, so it may only stand where no answer says otherwise. */}
        {data.analysis ? null : <TripStreet hasStart hasEnd purpose={data.purpose} />}
        <div className="flex flex-wrap items-center gap-5 p-5 sm:p-8">
          <IconTile drawing={drawing} tone={tone} className="size-14" />
          <div className="min-w-0 flex-1 basis-64">
            <h2 className="af-h2 break-words">{tripLabel(data)}</h2>
            <p className="mt-1.5 text-muted">{label}</p>
          </div>
          {data.field_nominated ? <Badge label="Nominated in the field" tone="info" /> : null}
        </div>
      </section>
      <Unlock analysis={data.analysis} />
      <FollowUp trip={data} />
    </div>
  );
}

function Unlock({ analysis }: { readonly analysis: TripAnalysis | null }) {
  return (
    <section aria-labelledby="unlock-heading">
      <h2 id="unlock-heading" className="af-h2">
        What would unlock this trip?
      </h2>
      {analysis ? (
        <UnlockOptions analysis={analysis} />
      ) : (
        <p className="mt-3 text-muted">Mapped trip analysis is unavailable for these landmarks.</p>
      )}
    </section>
  );
}

/** The trip as a ride. A trip without any modeled path has no street to ride: it stays a sketch. */
function UnlockPicture({ analysis }: { readonly analysis: TripAnalysis }) {
  const { baseline_reachable: isOpenToday, combined_reachable: isOpened, crossings } = analysis;
  const today = {
    lane: laneToday(analysis),
    text: isOpenToday
      ? "A connection exists in the current model."
      : "The current model finds no step-free connection.",
  };
  const repaired = crossings.length
    ? {
        lane: laneRepaired(analysis),
        text: `Fixing all listed crossings together: ${isOpened ? "modeled connection found" : "no modeled connection"}.`,
      }
    : null;
  const answers = repaired ? [today, repaired] : [today];
  if (!isOpened) return <TripLanes profileId="wheelchair" lanes={answers} />;
  return (
    <RouteRide profileId="wheelchair" today={today.lane} after={repaired?.lane}>
      {answers.map(({ text }) => (
        <li key={text} className="af-divider border-t pt-4 text-muted">
          {text}
        </li>
      ))}
    </RouteRide>
  );
}

function UnlockOptions({ analysis }: { readonly analysis: TripAnalysis }) {
  const { crossings } = analysis;
  return (
    <>
      <div className="mt-3">
        <Badge label="Modeled estimate" tone="modeled" />
      </div>
      <UnlockPicture analysis={analysis} />
      {crossings.length ? (
        <>
          <h3 className="af-h3 mt-10">Modeled crossing options</h3>
          <ul className="mt-4 grid gap-x-8 sm:grid-cols-2">
            {crossings.map((crossing) => (
              <li
                key={crossing.node_id}
                className="flex items-start gap-3.5 border-b border-line/60 py-4"
              >
                {crossing.alone_reachable ? (
                  <CircleCheck aria-hidden="true" className="size-6 shrink-0 text-success" />
                ) : (
                  <CircleX aria-hidden="true" className="size-6 shrink-0 text-error" />
                )}
                <div className="min-w-0">
                  <p className="font-bold break-words">{crossing.location || crossing.node_id}</p>
                  <p className="text-muted">
                    {crossing.alone_reachable
                      ? "Fixing this crossing alone opens a modeled connection."
                      : "Fixing this crossing alone is not enough in the model."}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </>
      ) : null}
      <div className="mt-8 max-w-[68ch] space-y-3 text-muted">
        {analysis.length_m === null ? null : (
          <p>
            Modeled path length:{" "}
            <strong className="text-ink">{Math.round(analysis.length_m)} m</strong>.
          </p>
        )}
        <p>{analysis.coverage_note}</p>
        {analysis.coverage_gap_edge_ids.length ? (
          <details>
            <summary className="af-link inline-flex min-h-11 cursor-pointer items-center">
              Segments with sidewalk coverage gaps ({analysis.coverage_gap_edge_ids.length})
            </summary>
            <ul className="list-disc pl-5 text-small break-all">
              {analysis.coverage_gap_edge_ids.map((edgeId) => (
                <li key={edgeId}>{edgeId}</li>
              ))}
            </ul>
          </details>
        ) : null}
        {analysis.attribution.length ? (
          <p className="text-small">Map sources: {analysis.attribution.join("; ")}</p>
        ) : null}
        <p className="text-small">
          Modeled results are estimates. Conditions along this trip require on-site verification.
        </p>
      </div>
    </>
  );
}

/** Only links to the city's own site over HTTPS are shown as city records. */
function isCityRecord(value: string | null): value is string {
  if (!value || !URL.canParse(value)) return false;
  const { protocol, username, password, hostname } = new URL(value);
  return (
    protocol === "https:" &&
    !username &&
    !password &&
    (hostname === "fremont.gov" || hostname.endsWith(".fremont.gov"))
  );
}

function EvidenceLink({ event }: { readonly event: Evidence }) {
  if (event.kind === "city_repair_record" && isCityRecord(event.reference))
    return (
      <a href={event.reference} className="af-link">
        Read city record
      </a>
    );
  const report = event.report_id ?? event.reference;
  if (event.kind === "report_linked" && isReportId(report))
    return (
      <Link href={`/report/track?id=${report}`} className="af-link">
        Open linked barrier report
      </Link>
    );
  return null;
}

function FollowUp({ trip }: { readonly trip: Detail }) {
  return (
    <section aria-labelledby="follow-up-heading">
      <h2 id="follow-up-heading" className="af-h2">
        Public repair follow-up
      </h2>
      <ol className="mt-6 space-y-7 border-l-2 border-line">
        <Entry date={trip.created_at.slice(0, 10)} dateTime={trip.created_at}>
          Nominated
        </Entry>
        {trip.events.map((event, index) => (
          <Entry
            key={`${event.recorded_at}-${index}`}
            date={event.observed_on}
            dateTime={event.observed_on}
          >
            {EVIDENCE_KINDS[event.kind] ?? "Evidence entry"}
            <span className="block font-normal">
              <EvidenceLink event={event} />
            </span>
          </Entry>
        ))}
      </ol>
      {trip.events.length ? null : (
        <p className="mt-6 text-muted">
          No field checks, linked reports, or city repair records have been added.
        </p>
      )}
    </section>
  );
}

function Entry({
  date,
  dateTime,
  children,
}: {
  readonly date: string;
  readonly dateTime: string;
  readonly children: React.ReactNode;
}) {
  return (
    <li className="relative pl-7">
      <span
        aria-hidden="true"
        className="absolute top-1 -left-[0.5625rem] size-4 rounded-full bg-primary"
      />
      <time dateTime={dateTime} className="text-small text-muted">
        {date}
      </time>
      <p className="text-lead font-semibold">{children}</p>
    </li>
  );
}
