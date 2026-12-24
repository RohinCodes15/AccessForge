"use client";

import { useEffect, useRef, useState, type SubmitEvent } from "react";
import { useActionStatus } from "@/components/motion/use-action-status";
import { ActionButton } from "@/components/ui/ActionButton";
import { ChoiceChips } from "@/components/ui/Chips";
import { Icon } from "@/components/ui/Icon";
import { FieldError } from "@/components/report/ReportField";
import { isReportId } from "@/lib/reports-api";
import { nominateTrip, PURPOSES, type Landmark, type Purpose } from "@/lib/trips-api";
import { LandmarkSearch } from "./LandmarkSearch";
import { TripStreet } from "./TripStreet";
import { useWrite } from "./use-trip-requests";

const OFFLINE = "Nominations cannot be saved right now. Please try again later.";
const ENDS_ERROR_ID = "trip-ends-error";
const PURPOSE_ERROR_ID = "trip-purpose-error";

const PURPOSE_OPTIONS = (Object.keys(PURPOSES) as Purpose[]).map((value) => ({
  value,
  label: PURPOSES[value].label,
  icon: <Icon drawing={PURPOSES[value].drawing} className="size-5" />,
}));

export type TripDraft = {
  readonly start: string;
  readonly end: string;
  readonly purpose: Purpose | "";
};
const EMPTY_DRAFT: TripDraft = { start: "", end: "", purpose: "" };

/** Same-named landmarks carry their OpenStreetMap reference, so each choice is unambiguous. */
function landmarkOptions(landmarks: readonly Landmark[]) {
  const names = landmarks.map(({ name }) => name);
  return landmarks.map(({ key, name }) => ({
    key,
    label: names.indexOf(name) === names.lastIndexOf(name) ? name : `${name} (${key})`,
  }));
}

function endsProblem({ start, end }: TripDraft, wasAttempted: boolean): string {
  if (start && start === end) return "Choose two different landmarks.";
  return wasAttempted && !(start && end)
    ? "Search for and choose both a start and an end landmark."
    : "";
}

export function NominateTrip({
  landmarks,
  onSaved,
  isOffline = false,
  example,
}: {
  readonly landmarks: readonly Landmark[];
  readonly onSaved: (id: string) => void;
  /** Example view: the form can be tried, but nothing can be sent. */
  readonly isOffline?: boolean;
  /** Filled in to start with. The form then takes the focus, to show what changed. */
  readonly example?: TripDraft;
}) {
  const [draft, setDraft] = useState(example ?? EMPTY_DRAFT);
  const [wasAttempted, setWasAttempted] = useState(false);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const write = useWrite();
  const status = useActionStatus(write.busy, write.error ? "error" : "success");
  const { start, end, purpose } = draft;
  const isSame = start !== "" && start === end;
  const problem = endsProblem(draft, wasAttempted);
  const isPurposeMissing = wasAttempted && !purpose;
  const options = landmarkOptions(landmarks);
  const startLabel = landmarks.find((item) => item.key === start)?.name;
  const endLabel = !isSame ? landmarks.find((item) => item.key === end)?.name : undefined;

  useEffect(() => {
    if (example) headingRef.current?.focus();
  }, [example]);

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    setWasAttempted(true);
    if (!start || !end || isSame || !purpose) return;
    await write.run(async () => {
      if (isOffline) throw new Error(OFFLINE);
      const { data } = await nominateTrip({ start_key: start, end_key: end, purpose });
      if (!isReportId(data?.id))
        throw new Error(
          "Submission returned no valid trip reference. Check the list before retrying.",
        );
      onSaved(data.id);
    });
  }

  return (
    // Above the list that follows, so the landmark menus can hang over it.
    <form className="af-card z-10" onSubmit={submit} noValidate>
      <div className="relative">
        <TripStreet
          hasStart={start !== ""}
          hasEnd={end !== "" && !isSame}
          purpose={purpose}
          startName={startLabel}
          endName={endLabel}
          onSelectPurpose={(value) => setDraft((current) => ({ ...current, purpose: value }))}
          className="min-h-80 rounded-t-card sm:min-h-96"
        />
        <div className="pointer-events-none absolute inset-x-0 top-0 p-5 sm:p-8">
          <h2
            ref={headingRef}
            tabIndex={-1}
            className="af-h2 pointer-events-auto w-fit rounded-control outline-offset-8"
          >
            Nominate a trip
          </h2>
          <p className="mt-2 max-w-[52ch] text-balance text-muted">
            Your landmarks and trip purpose will be public. No name or home address is needed.
          </p>
        </div>
      </div>
      {landmarks.length < 2 ? (
        <p className="p-5 sm:p-8">
          Two mapped public landmarks are needed before nominations can open.
        </p>
      ) : (
        <fieldset disabled={write.busy} className="min-w-0 space-y-7 p-5 sm:p-8">
          <legend className="sr-only">Trip nomination</legend>
          <div className="grid gap-x-10 gap-y-5 sm:grid-cols-2">
            <LandmarkSearch
              label="Start landmark"
              options={options}
              value={start}
              onChange={(key) => setDraft((current) => ({ ...current, start: key }))}
              isInvalid={wasAttempted && !start}
              describedBy={problem && !start ? ENDS_ERROR_ID : undefined}
            />
            <LandmarkSearch
              label="End landmark"
              options={options}
              value={end}
              onChange={(key) => setDraft((current) => ({ ...current, end: key }))}
              isInvalid={isSame || (wasAttempted && !end)}
              describedBy={problem && (isSame || !end) ? ENDS_ERROR_ID : undefined}
            />
            {problem ? (
              <div role="alert" className="sm:col-span-2">
                <FieldError id={ENDS_ERROR_ID} error={problem} />
              </div>
            ) : null}
          </div>
          <div>
            <ChoiceChips
              legend="Why this trip matters"
              options={PURPOSE_OPTIONS}
              value={purpose}
              onChange={(value) => setDraft((current) => ({ ...current, purpose: value }))}
              describedBy={isPurposeMissing ? PURPOSE_ERROR_ID : undefined}
            />
            {isPurposeMissing ? (
              <div role="alert">
                <FieldError id={PURPOSE_ERROR_ID} error="Choose why this trip matters." />
              </div>
            ) : null}
          </div>
          <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
            <ActionButton
              type="submit"
              disabled={isSame}
              status={status}
              pendingLabel="Submitting…"
              successLabel="Trip nominated"
              errorLabel="Not submitted"
              data-lit={start && end && !isSame && purpose ? "" : undefined}
            >
              Nominate trip
            </ActionButton>
            {write.error ? (
              <p role="alert" className="font-semibold text-blocked">
                {write.error}
              </p>
            ) : null}
          </div>
        </fieldset>
      )}
    </form>
  );
}
