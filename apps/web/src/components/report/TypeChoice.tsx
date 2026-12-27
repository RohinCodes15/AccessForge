"use client";

import { Check } from "lucide-react";
import { m } from "motion/react";
import { MOTION_SPRING } from "@/components/motion/motion-tokens";
import { BARRIER_TYPES, BARRIER_TYPE_LABELS, type BarrierType } from "@/lib/barriers";
import { BarrierView } from "./BarrierView";
import { FieldError } from "./ReportField";

type TypeChoiceProps = {
  readonly value: string;
  /** The model's guess from the photo, marked on its picture. */
  readonly suggested?: BarrierType;
  readonly error?: string;
  readonly onChange: (type: BarrierType) => void;
  /** The type under the mouse, so the camera can look at it. */
  readonly onPoint: (type: BarrierType | null) => void;
};

const ERROR_ID = "report-type-error";

// Native radios under pictures of each barrier: arrow keys move between them, Space selects. The
// error summary links to #report-type, which is the first radio.
export function TypeChoice({ value, suggested, error, onChange, onPoint }: TypeChoiceProps) {
  return (
    <fieldset aria-describedby={error ? ERROR_ID : undefined} className="@container min-w-0">
      <legend className="af-h3">Barrier type</legend>
      <div className="mt-4 grid gap-2.5 @lg:grid-cols-5" onPointerLeave={() => onPoint(null)}>
        {BARRIER_TYPES.map((type, index) => {
          const isChecked = type === value;
          return (
            <label
              key={type}
              onPointerEnter={(event) => {
                if (event.pointerType === "mouse") onPoint(type);
              }}
              className="group relative flex cursor-pointer items-center gap-3.5 rounded-card bg-surface p-1.5 pr-4 text-small leading-snug font-semibold text-ink ring-1 ring-control transition-transform duration-300 ease-spring ring-inset active:scale-[0.96] has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-3 has-[:focus-visible]:outline-accent @lg:flex-col @lg:items-stretch @lg:gap-2 @lg:pr-1.5 @lg:pb-3"
            >
              <input
                type="radio"
                name="report-type"
                id={index === 0 ? "report-type" : undefined}
                value={type}
                checked={isChecked}
                onChange={() => onChange(type)}
                // Invisible but full-size, so the click lands on the radio itself.
                className="absolute inset-0 z-10 m-0 cursor-pointer appearance-none opacity-0"
              />
              {isChecked ? (
                // One lit frame glides between the pictures instead of each flashing on and off.
                <m.span
                  layoutId="report-type-selected"
                  transition={MOTION_SPRING}
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 rounded-card shadow-[0_0_34px_-6px_var(--color-lamp)] ring-3 ring-lamp ring-inset"
                />
              ) : null}
              <span className="relative block w-24 shrink-0 overflow-hidden rounded-[1.1rem] @lg:w-full">
                <BarrierView
                  type={type}
                  className={`aspect-[4/3] w-full transition-[transform,opacity] duration-500 ease-out-long group-hover:scale-108 ${
                    value && !isChecked ? "opacity-55 group-hover:opacity-100" : ""
                  }`}
                />
                {type === suggested ? (
                  // The status under the photo says the same in words.
                  <span
                    aria-hidden="true"
                    className="af-spring-in absolute top-1.5 left-1.5 rounded-full border border-dashed border-modeled bg-modeled-soft px-2 text-caption font-bold text-modeled"
                  >
                    Guess
                  </span>
                ) : null}
              </span>
              <span className="flex min-w-0 flex-1 items-start justify-between gap-1 @lg:px-1.5 @lg:text-caption">
                {BARRIER_TYPE_LABELS[type]}
                {isChecked ? (
                  <span
                    aria-hidden="true"
                    className="af-spring-in flex size-6 shrink-0 items-center justify-center rounded-full bg-lamp text-on-lamp @lg:absolute @lg:top-3 @lg:right-3"
                  >
                    <Check className="size-4" strokeWidth={3.5} />
                  </span>
                ) : null}
              </span>
            </label>
          );
        })}
      </div>
      <FieldError id={ERROR_ID} error={error} />
    </fieldset>
  );
}
