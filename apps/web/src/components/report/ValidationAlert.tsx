/**
 * The list of checks is adapted from KokonutUI "Inline Alert" v1.0.0 (MIT), https://kokonutui.com.
 * Changes: checks are the report's real steps and pass only when the person fixes them (the
 * original passed them on a timer); no deploy phase or dismiss. The look is AccessForge's own.
 */

import { Check, X } from "lucide-react";
import type { CSSProperties, Ref } from "react";

export type StepCheck = {
  readonly name: string;
  /** The field focused when the existing error text is chosen. */
  readonly target: string;
  /** The error text shown when the report was submitted. */
  readonly detail: string;
  readonly isOk: boolean;
};

type Props = {
  readonly checks: readonly StepCheck[];
  readonly alertRef: Ref<HTMLDivElement>;
};

const HEADING_ID = "report-errors-heading";

/** What stopped the report, step by step. Each row turns green as soon as it is fixed. */
export function ValidationAlert({ checks, alertRef }: Props) {
  const left = checks.filter((check) => !check.isOk);
  const fixedShare = (checks.length - left.length) / checks.length;
  const isAllFixed = left.length === 0;
  const message = isAllFixed
    ? "All steps fixed. Submit the report again."
    : `${left.length} of ${checks.length} ${checks.length === 1 ? "step needs" : "steps need"} attention.`;
  return (
    <div
      ref={alertRef}
      // A named group to receive focus; the assertive announcement is the sr-only alert inside,
      // so steps turning green while someone types are spoken politely instead.
      role="group"
      tabIndex={-1}
      aria-labelledby={HEADING_ID}
      className="af-shake relative isolate scroll-mt-48 overflow-hidden rounded-card bg-blocked-soft p-6 text-ink ring-1 ring-blocked/60 ring-inset"
    >
      {/* Green runs in from the left as steps are fixed. */}
      <span
        aria-hidden="true"
        className="absolute inset-0 -z-10 origin-left bg-success-soft transition-transform duration-500 ease-out-long"
        style={{ transform: `scaleX(${fixedShare})` }}
      />
      <h2 id={HEADING_ID} className="af-h3">
        Please correct your report
      </h2>
      {/* Announced when the summary appears; later edits update the polite line below. */}
      <p role="alert" className="sr-only">
        {`Please correct your report. ${checks.map((check) => check.detail).join(" ")}`}
      </p>
      <p aria-live="polite" className="mt-1 text-small tabular-nums">
        {message}
      </p>
      <ul className="mt-4 grid gap-x-8 gap-y-3 sm:grid-cols-2">
        {checks.map((check, index) => (
          <CheckRow key={check.target} check={check} index={index} />
        ))}
      </ul>
    </div>
  );
}

function CheckRow({ check, index }: { readonly check: StepCheck; readonly index: number }) {
  const Mark = check.isOk ? Check : X;
  return (
    <li className="af-unfold flex items-start gap-3" style={{ "--i": index } as CSSProperties}>
      <span
        // A new key replays the spring when the row changes state.
        key={String(check.isOk)}
        aria-hidden="true"
        className={`af-spring-in flex size-7 shrink-0 items-center justify-center rounded-full text-canvas ${check.isOk ? "bg-success" : "bg-blocked"}`}
      >
        <Mark className="size-4" strokeWidth={3.5} />
      </span>
      <div className="min-w-0">
        <p>
          <span className="font-bold">{check.name}</span>{" "}
          <span className={`text-small ${check.isOk ? "text-success" : "text-blocked"}`}>
            {check.isOk ? "Done" : "Not done yet"}
          </span>
        </p>
        {check.isOk ? null : (
          <a
            href={`#${check.target}`}
            className="inline-block py-0.5 text-small underline decoration-2 underline-offset-4"
            onClick={(event) => {
              event.preventDefault();
              document.getElementById(check.target)?.focus();
            }}
          >
            {check.detail}
          </a>
        )}
      </div>
    </li>
  );
}
