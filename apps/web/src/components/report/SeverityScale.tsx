"use client";

import { MAX_SEVERITY, MIN_SEVERITY, severityLabel, type Severity } from "@/lib/barriers";
import { SEVERITY_FILLS } from "@/lib/tones";
import { FieldError } from "./ReportField";

type SeverityScaleProps = {
  readonly value: string;
  readonly error?: string;
  readonly onChange: (value: string) => void;
};

const LEVELS = Array.from(
  { length: MAX_SEVERITY - MIN_SEVERITY + 1 },
  (_, index) => (MIN_SEVERITY + index) as Severity,
);
const ERROR_ID = "report-severity-error";
const HELP_ID = "report-severity-help";
/** Bars rise from a little under half the height of the scale to all of it. */
const LOWEST_SHARE = 44;
const RISE_SHARE = 14;
const FILL_STEP_MS = 55;

// A 1–5 scale of native radios drawn as rising bars: arrow keys step through it, and every bar up
// to the chosen one fills in turn. The number on each bar and the words below say the same.
export function SeverityScale({ value, error, onChange }: SeverityScaleProps) {
  const chosen = Number(value);
  return (
    <fieldset aria-describedby={`${HELP_ID}${error ? ` ${ERROR_ID}` : ""}`} className="min-w-0">
      <legend className="af-h3">Severity (1–5)</legend>
      <div className="mt-4 grid h-32 grid-cols-5 items-end gap-2">
        {LEVELS.map((level, index) => {
          const isChecked = level === chosen;
          const isFilled = level <= chosen;
          return (
            <label
              key={level}
              style={{ height: `${LOWEST_SHARE + index * RISE_SHARE}%` }}
              className={`relative flex cursor-pointer items-end justify-center overflow-hidden rounded-control bg-surface pb-2.5 ring-1 ring-control transition-transform duration-300 ease-spring ring-inset hover:-translate-y-1 active:scale-[0.96] has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-3 has-[:focus-visible]:outline-accent ${
                isFilled ? "text-on-severity" : "text-ink"
              }`}
            >
              <input
                type="radio"
                name="report-severity"
                id={index === 0 ? "report-severity" : undefined}
                value={level}
                checked={isChecked}
                onChange={() => onChange(String(level))}
                // Invisible but full-size, so the click lands on the radio itself.
                className="absolute inset-0 z-10 m-0 cursor-pointer appearance-none opacity-0"
              />
              <span
                aria-hidden="true"
                className={`absolute inset-0 origin-bottom transition-transform duration-500 ease-spring ${SEVERITY_FILLS[level]} ${isFilled ? "" : "scale-y-0"}`}
                style={{ transitionDelay: `${isFilled ? index * FILL_STEP_MS : 0}ms` }}
              />
              <span
                className={`relative flex size-8 items-center justify-center rounded-full af-display text-h3 leading-none ${isFilled ? "text-on-severity" : ""} ${isChecked ? "ring-3 ring-on-severity" : ""}`}
              >
                {level}
              </span>
            </label>
          );
        })}
      </div>
      <div
        id={HELP_ID}
        className="mt-3 grid grid-cols-[1fr_auto_1fr] items-center gap-3 text-small text-muted"
      >
        <span>1 is least severe</span>
        <span aria-live="polite" className="font-bold text-ink">
          {value ? severityLabel(chosen as Severity) : "Not chosen yet"}
        </span>
        <span className="text-right">5 is most severe</span>
      </div>
      <FieldError id={ERROR_ID} error={error} />
    </fieldset>
  );
}
