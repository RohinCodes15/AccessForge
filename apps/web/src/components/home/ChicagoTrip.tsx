"use client";

import { useState } from "react";
import trip from "./chicago-trip.json";

const METERS_PER_SECOND = 1;
const SECONDS_PER_MINUTE = 60;
const minutes = (meters: number) => Math.round(meters / METERS_PER_SECOND / SECONDS_PER_MINUTE);
const meters = (value: number) => Math.round(value).toLocaleString("en-US");
const savedMeters = trip.beforeMeters - trip.afterMeters;

const width = 320;
const height = 175;
const padding = 18;
const longitudeScale = Math.cos((trip.before[0]![1]! * Math.PI) / 180);
const projected = [...trip.before, ...trip.after].map(([lon, lat]) => [
  lon! * longitudeScale,
  lat!,
]);
const left = Math.min(...projected.map(([x]) => x!));
const top = Math.max(...projected.map(([, y]) => y!));
const scale = Math.min(
  (width - padding * 2) / (Math.max(...projected.map(([x]) => x!)) - left),
  (height - padding * 2) / (top - Math.min(...projected.map(([, y]) => y!))),
);
const point = ([lon, lat]: number[]) =>
  [padding + (lon! * longitudeScale - left) * scale, padding + (top - lat!) * scale] as const;

export function ChicagoTrip() {
  const [after, setAfter] = useState(false);
  const route = after ? trip.after : trip.before;
  const ends = [point(route[0]!), point(route.at(-1)!)];

  return (
    <section aria-labelledby="chicago-trip-heading" className="af-page py-10">
      <div className="af-card space-y-5 p-5 sm:p-8">
        <h2 id="chicago-trip-heading" className="af-h2">
          A wheelchair trip to a Chicago clinic
        </h2>
        <p>From a residential Census block to {trip.clinic}.</p>
        <div role="group" aria-label="Clinic trip comparison" className="flex flex-wrap gap-2">
          <button
            type="button"
            className="af-button-secondary"
            aria-pressed={!after}
            onClick={() => setAfter(false)}
          >
            Today
          </button>
          <button
            type="button"
            className="af-button-secondary"
            aria-pressed={after}
            onClick={() => setAfter(true)}
          >
            After planned repairs
          </button>
        </div>
        <div className="grid gap-5 sm:grid-cols-2">
          <svg
            aria-hidden="true"
            viewBox={`0 0 ${width} ${height}`}
            className="w-full rounded-card bg-abyss/60"
          >
            <polyline
              points={route
                .map(point)
                .map(([x, y]) => `${x},${y}`)
                .join(" ")}
              fill="none"
              stroke="currentColor"
              strokeWidth="3"
              strokeDasharray={after ? undefined : "6 4"}
              className={after ? "text-success" : "text-ink"}
            />
            {ends.map(([x, y], index) => (
              <circle key={index} cx={x} cy={y} r="5" className="fill-ink" />
            ))}
          </svg>
          <div role="status" className="space-y-2">
            {after ? (
              <>
                <h3 className="af-h3">Open within {meters(trip.limitMeters)} m</h3>
                <p>
                  {meters(trip.afterMeters)} m, about {minutes(trip.afterMeters)} min.
                </p>
                <p className="font-semibold">
                  {meters(savedMeters)} m and about {minutes(savedMeters)} min saved compared with
                  today’s detour.
                </p>
              </>
            ) : (
              <>
                <h3 className="af-h3">Blocked within {meters(trip.limitMeters)} m</h3>
                <p>
                  The modeled detour is {meters(trip.beforeMeters)} m, about{" "}
                  {minutes(trip.beforeMeters)} min.
                </p>
              </>
            )}
          </div>
        </div>
        <p className="text-small text-muted">
          This example starts at a Census block’s mapped street connection. Route and time are
          modeled from OpenStreetMap and mapped barriers at an assumed speed of 1 m/s. Conditions
          may differ on site.
        </p>
      </div>
    </section>
  );
}
