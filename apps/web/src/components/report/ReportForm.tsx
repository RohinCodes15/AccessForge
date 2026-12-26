"use client";

import Link from "next/link";
import {
  Camera,
  Eye,
  EyeOff,
  LoaderCircle,
  MapPin,
  MessageSquareText,
  Signal,
  TrafficCone,
} from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import type { BarrierType, LngLat } from "@/lib/barriers";
import { BARRIER_TYPES } from "@/lib/barriers";
import {
  MAX_DESCRIPTION_LENGTH,
  parseLocation,
  validateReport,
  type ReportDraft,
  type ReportErrors,
} from "@/lib/report";
import type { PhotoSuggestion } from "@/lib/photo-model";
import { isReportId, reportStatusLabel, submitPhotoReport, submitReport } from "@/lib/reports-api";
import { PhotoField } from "./PhotoField";
import { PhotoSuggest } from "./PhotoSuggest";
import { Receipt, type SentReport } from "./Receipt";
import { FieldError } from "./ReportField";
import { ReportLocation } from "./ReportLocation";
import { nextStep, ReportProgress, type ProgressItem } from "./ReportProgress";
import { SeverityPicture } from "./SeverityPicture";
import { SeverityScale } from "./SeverityScale";
import { StepStatus } from "./StepStatus";
import { TypeChoice } from "./TypeChoice";
import { ValidationAlert, type StepCheck } from "./ValidationAlert";
import { Toaster, usePromiseToast } from "@/components/ui/PromiseToast";

const EMPTY_DRAFT: ReportDraft = { type: "", description: "", latitude: "", longitude: "" };
// The counter turns to the warning colour near the limit.
const DESCRIPTION_WARN_SHARE = 0.9;

// Which checklist step each field error belongs to. Latitude and longitude are one step.
const STEP_FOR_FIELD: Readonly<Record<string, string>> = {
  type: "report-type",
  description: "report-description",
  latitude: "report-latitude",
  longitude: "report-latitude",
  severity: "report-severity",
  photo: "report-photo",
};

/** The steps that failed at submit, each still showing its original error text until fixed. */
function stepChecks(
  submitErrors: ReportErrors,
  items: readonly ProgressItem[],
  photoProblem: string | undefined,
): readonly StepCheck[] {
  const details = new Map<string, string[]>();
  for (const [field, error] of Object.entries(submitErrors)) {
    const target = STEP_FOR_FIELD[field];
    if (target && error) details.set(target, [...(details.get(target) ?? []), error]);
  }
  return items
    .filter((item) => details.has(item.target))
    .map((item) => ({
      name: item.label,
      target: item.target,
      detail: (details.get(item.target) ?? []).join(" "),
      isOk: item.target === "report-photo" ? !photoProblem : item.isDone,
    }));
}

function Description({
  value,
  error,
  onChange,
}: {
  readonly value: string;
  readonly error?: string;
  readonly onChange: (value: string) => void;
}) {
  const share = value.length / MAX_DESCRIPTION_LENGTH;
  const isNearLimit = share >= DESCRIPTION_WARN_SHARE;
  return (
    <div>
      <label htmlFor="report-description" className="af-h3">
        Description
      </label>
      <p id="description-help" className="mt-1.5 max-w-[62ch] text-small text-muted">
        Say what is in the way and where on the sidewalk it is. Leave out names and private
        information. Up to {MAX_DESCRIPTION_LENGTH} characters.
      </p>
      <textarea
        id="report-description"
        required
        rows={4}
        maxLength={MAX_DESCRIPTION_LENGTH}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="af-input mt-4 block"
        aria-invalid={Boolean(error)}
        aria-describedby={`description-help${error ? " report-description-error" : ""}`}
      />
      {/* Visual only: the help text already states the limit, and maxLength enforces it. */}
      <div aria-hidden="true" className="mt-2.5 flex items-center gap-3">
        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-ink/12">
          <div
            className={`h-full origin-left rounded-full transition-transform duration-200 ease-out ${isNearLimit ? "bg-blocked" : "bg-lamp"}`}
            style={{ transform: `scaleX(${share})` }}
          />
        </div>
        <span
          className={`text-caption tabular-nums ${isNearLimit ? "font-bold text-blocked" : "text-muted"}`}
        >
          {value.length} of {MAX_DESCRIPTION_LENGTH}
        </span>
      </div>
      <FieldError id="report-description-error" error={error} />
    </div>
  );
}

const AUDIENCES = [
  {
    who: "Anyone can see",
    what: "The barrier type, severity and location, as soon as you submit. Check the pin.",
    Mark: Eye,
  },
  {
    who: "Only reviewers can see",
    what: "Your photo. Your description too, until a reviewer confirms the report.",
    Mark: EyeOff,
  },
] as const;

/** Who can see what, right where the report is sent. */
function Audience() {
  return (
    <dl className="grid gap-5 sm:grid-cols-2">
      {AUDIENCES.map(({ who, what, Mark }) => (
        <div key={who} className="relative pl-9">
          <dt className="font-bold text-ink">
            <Mark aria-hidden="true" className="absolute top-0.5 left-0 size-6 text-accent" />
            {who}
          </dt>
          <dd className="mt-1 text-small text-muted">{what}</dd>
        </div>
      ))}
    </dl>
  );
}

function progressItems(
  draft: ReportDraft,
  severity: string,
  hasPhoto: boolean,
): readonly ProgressItem[] {
  return [
    {
      label: "Photo (optional)",
      target: "report-photo",
      Mark: Camera,
      isDone: hasPhoto,
      isOptional: true,
    },
    {
      label: "Barrier type",
      target: "report-type",
      Mark: TrafficCone,
      isDone: draft.type !== "",
    },
    { label: "Severity", target: "report-severity", Mark: Signal, isDone: severity !== "" },
    {
      label: "Description",
      target: "report-description",
      Mark: MessageSquareText,
      isDone: draft.description.trim() !== "",
    },
    {
      label: "Location",
      target: "report-latitude",
      Mark: MapPin,
      isDone: parseLocation(draft.latitude, draft.longitude) !== null,
    },
  ];
}

/** One report after another: each starts with an empty form. */
export function ReportForm() {
  const [round, setRound] = useState(0);
  return (
    <SingleReport
      key={round}
      isAnother={round > 0}
      onAgain={() => setRound((count) => count + 1)}
    />
  );
}

function SingleReport({
  isAnother,
  onAgain,
}: {
  readonly isAnother: boolean;
  readonly onAgain: () => void;
}) {
  const [severity, setSeverity] = useState("");
  const [sending, setSending] = useState(false);
  const [failure, setFailure] = useState("");
  const locked = useRef(false);
  const [draft, setDraft] = useState<ReportDraft>(EMPTY_DRAFT);
  const [errors, setErrors] = useState<ReportErrors>({});
  const [photoProblem, setPhotoProblem] = useState<string | undefined>();
  const [photo, setPhoto] = useState<Blob | null>(null);
  const [isPreparing, setIsPreparing] = useState(false);
  const [suggestion, setSuggestion] = useState<PhotoSuggestion | null>(null);
  const [attempts, setAttempts] = useState(0);
  const [receipt, setReceipt] = useState<SentReport | null>(null);
  const [pointedType, setPointedType] = useState<BarrierType | null>(null);
  const confirmed = receipt !== null;
  const summaryRef = useRef<HTMLDivElement>(null);
  const confirmationRef = useRef<HTMLHeadingElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  // Field errors as they stood at the last submit; the alert lists their steps until resubmitted.
  const [submitErrors, setSubmitErrors] = useState<ReportErrors>({});
  const toaster = usePromiseToast();
  const items = progressItems(draft, severity, photo !== null);
  const checks = stepChecks(submitErrors, items, photoProblem);
  useEffect(() => {
    if (attempts) (confirmed ? confirmationRef : summaryRef).current?.focus();
  }, [attempts, confirmed]);
  useEffect(() => {
    // The button that asked for another report is gone, so its focus moves to the first field.
    if (isAnother) document.getElementById("report-photo")?.focus();
  }, [isAnother]);
  const chosenType = BARRIER_TYPES.find((type) => type === draft.type) ?? null;

  function edit(field: keyof ReportDraft, value: string) {
    setDraft((previous) => ({ ...previous, [field]: value }));
    setErrors((previous) => {
      const next = { ...previous };
      delete next[field];
      return next;
    });
    setReceipt(null);
  }
  function chooseLocation(location: LngLat) {
    setDraft((previous) => ({
      ...previous,
      latitude: location.lat.toFixed(6),
      longitude: location.lng.toFixed(6),
    }));
    setErrors((previous) => {
      const next = { ...previous };
      delete next.latitude;
      delete next.longitude;
      return next;
    });
    setReceipt(null);
  }
  function changePhoto(error: string | undefined) {
    setPhotoProblem(error);
    setErrors((previous) => {
      const next = { ...previous };
      delete next.photo;
      return next;
    });
    setReceipt(null);
  }
  function chooseSeverity(value: string) {
    setSeverity(value);
    setErrors((previous) => ({ ...previous, severity: undefined }));
  }
  function applySuggestion(next: PhotoSuggestion) {
    edit("type", next.type);
    chooseSeverity(String(next.severity));
  }
  function receiveSuggestion(next: PhotoSuggestion | null) {
    setSuggestion(next);
    if (!next) return;
    // Only empty fields are filled; the reporter's own choices stay, even ones made meanwhile.
    setDraft((previous) => (previous.type ? previous : { ...previous, type: next.type }));
    setSeverity((previous) => previous || String(next.severity));
    setErrors((previous) => ({ ...previous, type: undefined, severity: undefined }));
  }
  async function check(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (locked.current || confirmed) return;
    const problems = {
      ...validateReport(draft),
      ...(photoProblem ? { photo: photoProblem } : {}),
      ...(isPreparing ? { photo: "Wait until the photo is ready, then submit again." } : {}),
      ...(!severity ? { severity: "Choose a severity from 1 to 5." } : {}),
    };
    setErrors(problems);
    setSubmitErrors(problems);
    setFailure("");
    if (Object.keys(problems).length === 0) {
      locked.current = true;
      setSending(true);
      try {
        await toaster.show(save, {
          loading: "Submitting report",
          success: ["Report submitted", "It is pending verification by a reviewer."],
          error: (error) => [
            "Report not submitted",
            error instanceof Error ? error.message : "Submission failed.",
          ],
          // Retry re-runs the whole submit, so it checks the current form again.
          onRetry: () => formRef.current?.requestSubmit(),
        });
      } catch {
        // save() already recorded the failure for the page; the toast shows it with Retry.
      } finally {
        locked.current = false;
        setSending(false);
      }
    }
    setAttempts((count) => count + 1);
  }
  async function save() {
    try {
      const response = await (photo
        ? submitPhotoReport(draft, Number(severity), photo, suggestion)
        : submitReport(draft, Number(severity)));
      if (!isReportId(response?.data?.id))
        throw new Error("The service returned no valid report ID.");
      setReceipt({
        id: response.data.id,
        status: reportStatusLabel(response.data.state),
        hasPhoto: photo !== null,
      });
    } catch (error) {
      setFailure(
        `${error instanceof Error ? error.message : "Submission failed."} Your report may have arrived if the connection was lost.`,
      );
      throw error;
    }
  }
  return (
    <form
      ref={formRef}
      noValidate
      onSubmit={check}
      className="space-y-10 sm:space-y-12"
      aria-label="Barrier report"
    >
      <ReportProgress items={items} />
      {checks.length > 0 ? (
        // A new key shakes the summary again when the report is submitted unfixed.
        <ValidationAlert key={attempts} checks={checks} alertRef={summaryRef} />
      ) : null}
      {receipt ? (
        <Receipt receipt={receipt} headingRef={confirmationRef} onAgain={onAgain} />
      ) : null}
      {failure ? (
        <p
          ref={summaryRef}
          tabIndex={-1}
          role="alert"
          className="af-shake scroll-mt-48 rounded-card bg-blocked-soft p-6 text-ink ring-1 ring-blocked/60 ring-inset"
        >
          {failure}{" "}
          <Link href="/barriers" className="af-link">
            Check the reports list before retrying
          </Link>
          .
        </p>
      ) : null}
      <fieldset
        disabled={sending || confirmed}
        className="grid min-w-0 gap-x-14 gap-y-12 disabled:opacity-60 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]"
      >
        {/* First, so a suggestion fills in the fields that follow. Stays beside them on wide screens. */}
        <div className="min-w-0 lg:sticky lg:top-40 lg:self-start">
          <PhotoField
            error={photoProblem}
            aim={pointedType ?? chosenType}
            onError={changePhoto}
            onPhotoChange={(next) => {
              setPhoto(next);
              setSuggestion(null);
            }}
            onPreparing={setIsPreparing}
          >
            {photo ? (
              <PhotoSuggest
                photo={photo}
                suggestion={suggestion}
                isDifferent={
                  suggestion !== null &&
                  (draft.type !== suggestion.type || severity !== String(suggestion.severity))
                }
                onSuggestion={receiveSuggestion}
                onUse={applySuggestion}
              />
            ) : null}
          </PhotoField>
        </div>
        <div className="min-w-0 space-y-12">
          <TypeChoice
            value={draft.type}
            suggested={suggestion?.type}
            error={errors.type}
            onChange={(type) => edit("type", type)}
            onPoint={setPointedType}
          />
          <div>
            <SeverityScale value={severity} error={errors.severity} onChange={chooseSeverity} />
            <SeverityPicture type={draft.type} severity={severity} />
          </div>
          <Description
            value={draft.description}
            error={errors.description}
            onChange={(value) => edit("description", value)}
          />
          <ReportLocation draft={draft} errors={errors} onEdit={edit} onSelect={chooseLocation} />
          <div className="af-card p-6 sm:p-7">
            <Audience />
            <div className="af-divider mt-6 flex flex-wrap items-center justify-between gap-4 border-t pt-6">
              {confirmed ? null : <StepStatus items={items} />}
              <button
                type="submit"
                data-lit={nextStep(items) === null || undefined}
                className="af-button-primary min-w-44"
              >
                {sending ? (
                  <LoaderCircle aria-hidden="true" className="size-5 animate-spin" />
                ) : null}
                {sending ? "Submitting…" : confirmed ? "Report submitted" : "Submit report"}
              </button>
            </div>
          </div>
        </div>
      </fieldset>
      <Toaster toaster={toaster} />
    </form>
  );
}
