"use client";

import { ArrowUpRight, Radar } from "lucide-react";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import type { BarrierType, LngLat } from "@/lib/barriers";
import { fetchReports, isReportId, reportStatusLabel } from "@/lib/reports-api";

const NEARBY_METERS = 100;
/** Enough of a report's ID to tell a few of them apart. */
const SHORT_ID_LENGTH = 8;
type Match = { id: string; meters: number; status: string };

export function NearbyReports({ type, point }: { type: BarrierType; point: LngLat }) {
  const [matches, setMatches] = useState<readonly Match[]>([]);
  const [nextPage, setNextPage] = useState<number | null>(1);
  const [checked, setChecked] = useState(0);
  const [total, setTotal] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const pending = useRef<AbortController | null>(null);
  useEffect(() => () => pending.current?.abort(), []);

  async function check() {
    if (pending.current || nextPage === null) return;
    const controller = new AbortController();
    pending.current = controller;
    setBusy(true);
    setError("");
    try {
      const [{ data, meta }, { LngLat: Coordinates }] = await Promise.all([
        fetchReports({ type, state: "all" }, nextPage, controller.signal, "omit"),
        import("maplibre-gl"),
      ]);
      if (controller.signal.aborted) return;
      const center = new Coordinates(point.lng, point.lat);
      const nearby = data.flatMap((report) => {
        if (!isReportId(report.id) || report.type !== type) return [];
        const meters = center.distanceTo(
          new Coordinates(report.location.longitude, report.location.latitude),
        );
        return meters <= NEARBY_METERS
          ? [{ id: report.id, meters, status: reportStatusLabel(report.state) }]
          : [];
      });
      setMatches((previous) =>
        [...new Map([...previous, ...nearby].map((r) => [r.id, r])).values()].sort(
          (a, b) => a.meters - b.meters,
        ),
      );
      setTotal(meta.total);
      setChecked(checked + data.length);
      setNextPage(data.length && meta.page * meta.limit < meta.total ? nextPage + 1 : null);
    } catch {
      if (!controller.signal.aborted)
        setError("Could not check nearby reports. Try again or continue submitting.");
    } finally {
      if (!controller.signal.aborted) {
        pending.current = null;
        setBusy(false);
      }
    }
  }
  return (
    <section aria-label="Nearby reports" className="af-card mt-5 p-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <p className="max-w-[40ch] text-small text-ink">
          Somebody may have reported this already. Look for the same barrier type within{" "}
          {NEARBY_METERS} m of your pin.
        </p>
        {nextPage !== null && (
          <button className="af-button-secondary" type="button" disabled={busy} onClick={check}>
            <Radar aria-hidden="true" className={`size-5 ${busy ? "animate-spin" : ""}`} />
            {busy ? "Checking…" : checked ? "Check older reports" : "Check nearby reports"}
          </button>
        )}
      </div>
      <p aria-live="polite" className="mt-3 text-small text-muted empty:hidden">
        {busy
          ? "Checking nearby reports…"
          : total !== null
            ? `Checked ${checked} of ${total} reports. ${matches.length} nearby.`
            : ""}
      </p>
      {error && (
        <p role="alert" className="mt-3 text-small font-semibold text-blocked">
          {error}
        </p>
      )}
      {matches.length > 0 && (
        <>
          <p className="mt-3 text-small text-ink">
            If one of these is your barrier, there is no need to report it again.
          </p>
          <ul className="mt-2 -mb-2 divide-y divide-ink/12">
            {matches.map((match, index) => (
              <li key={match.id} className="af-unfold" style={{ "--i": index } as CSSProperties}>
                <a
                  className="af-row flex min-h-12 items-center justify-between gap-4 px-2 py-2.5"
                  href={`/report/track?id=${match.id}`}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <span className="text-small font-semibold text-ink">
                    Report {match.id.slice(0, SHORT_ID_LENGTH)}, about {Math.round(match.meters)} m
                    away{" "}
                    <span className="block font-normal text-muted">
                      {match.status}. Opens in a new tab.
                    </span>
                  </span>
                  <ArrowUpRight aria-hidden="true" className="size-5 shrink-0 text-accent" />
                </a>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
