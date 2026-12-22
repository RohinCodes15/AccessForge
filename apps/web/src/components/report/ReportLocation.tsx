"use client";

import { ChevronDown } from "lucide-react";
import { useMemo } from "react";
import { BarrierMap } from "@/components/barriers/BarrierMap";
import { MapKey } from "@/components/barriers/MapKey";
import { PlaceFilters } from "@/components/barriers/PlaceFilters";
import { usePlaceTypes } from "@/components/barriers/use-place-types";
import { BARRIER_TYPES, type Barrier, type LngLat } from "@/lib/barriers";
import { parseLocation, type ReportDraft, type ReportErrors } from "@/lib/report";
import { NearbyReports } from "./NearbyReports";
import { FieldError } from "./ReportField";

const NO_BARRIERS: readonly Barrier[] = [];
type Props = {
  readonly draft: ReportDraft;
  readonly errors: ReportErrors;
  readonly onEdit: (field: keyof ReportDraft, value: string) => void;
  readonly onSelect: (location: LngLat) => void;
};

export function ReportLocation({ draft, errors, onEdit, onSelect }: Props) {
  const placeTypes = usePlaceTypes();
  const location = useMemo(
    () => parseLocation(draft.latitude, draft.longitude),
    [draft.latitude, draft.longitude],
  );
  const type = BARRIER_TYPES.find((value) => value === draft.type);
  return (
    <fieldset className="min-w-0">
      <legend className="af-h3">Location</legend>
      <p id="location-help" className="mt-1.5 max-w-[62ch] text-small text-muted">
        Tap or click the map to drop the pin. With a keyboard, focus the map, pan with the arrow
        keys, then choose “Use map center”. You can also type the coordinates.
      </p>
      <div className="mt-4 overflow-hidden rounded-card shadow-card ring-1 ring-ink/12">
        <BarrierMap
          barriers={NO_BARRIERS}
          selectedId={null}
          onSelect={() => {}}
          onLocationSelect={onSelect}
          location={location}
          placeTypes={placeTypes}
          className="h-80 sm:h-[26rem]"
          isFlyover
          isInPage
        />
      </div>
      <details className="group mt-3">
        <summary className="af-link inline-flex min-h-11 cursor-pointer list-none items-center gap-1.5 text-small [&::-webkit-details-marker]:hidden">
          Places and map key
          <ChevronDown
            aria-hidden="true"
            className="size-4 transition-transform duration-300 ease-spring group-open:rotate-180"
          />
        </summary>
        <div className="af-unfold space-y-6 pt-3 pb-2">
          <PlaceFilters {...placeTypes} />
          <MapKey showsReach={false} />
        </div>
      </details>
      <div className="mt-3 grid gap-4 sm:grid-cols-2">
        {(["latitude", "longitude"] as const).map((field) => (
          <div key={field}>
            <label htmlFor={`report-${field}`} className="af-label">
              {field === "latitude" ? "Latitude" : "Longitude"}
            </label>
            <input
              id={`report-${field}`}
              type="text"
              inputMode="decimal"
              required
              value={draft[field]}
              onChange={(event) => onEdit(field, event.target.value)}
              className="af-input mt-2 tabular-nums"
              aria-invalid={Boolean(errors[field])}
              aria-describedby={`location-help${errors[field] ? ` report-${field}-error` : ""}`}
            />
            <FieldError id={`report-${field}-error`} error={errors[field]} />
          </div>
        ))}
      </div>
      <p aria-live="polite" className="mt-3 text-small text-muted">
        {location
          ? `The pin is at ${location.lat.toFixed(6)}, ${location.lng.toFixed(6)}.`
          : "No pin on the map yet."}
      </p>
      {type && location && (
        <NearbyReports
          key={`${type}/${location.lat}/${location.lng}`}
          type={type}
          point={location}
        />
      )}
    </fieldset>
  );
}
