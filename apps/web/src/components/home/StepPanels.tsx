"use client";

import { useId, type ReactNode } from "react";
import { Odometer } from "@/components/ui/Odometer";
import { Slider } from "@/components/ui/Slider";
import { DOLLAR_STEP, MAX_DOLLARS } from "@/lib/city-planning";
import { dollars } from "./block-story";
import {
  decisionText,
  planFor,
  reportText,
  TRIPS_OPEN_AT,
  type Act,
  type Story,
} from "./how-it-works";

// The controls of each step. The 3D street answers to the pointer as well; these buttons and this
// slider do the same things for everyone.

export type StepPanelProps = { readonly story: Story; readonly act: (act: Act) => void };
/** How many decisions are in view. All of them are kept. */
const LOG_LINES = 2;

/** What has just happened. Read out only when the reader did it, not when the page scrolled there. */
function Said({
  id,
  isOwn,
  className = "min-h-[2.75em] lg:min-h-[3.2em]",
  children,
}: {
  readonly id?: string;
  readonly isOwn: boolean;
  /** Room for its longest text, so that nothing moves under a finger. */
  readonly className?: string;
  readonly children: ReactNode;
}) {
  return (
    <div
      id={id}
      aria-live={isOwn ? "polite" : "off"}
      className={`max-w-md text-pretty max-lg:leading-snug ${className}`}
    >
      {children}
    </div>
  );
}

export function ReportPanel({ story, act }: StepPanelProps) {
  const { photos, isPinned, isOwn } = story;
  const isWaiting = photos > 0 && !isPinned;
  return (
    <>
      <button
        type="button"
        onClick={() => act({ kind: isWaiting ? "pin" : "photo" })}
        // The lamp moves on to the next step once this one is done.
        className={`w-fit ${isPinned ? "af-button-secondary" : "af-button-primary"}`}
      >
        {isWaiting ? "Drop the pin" : photos ? "Take another photo" : "Take the photo"}
      </button>
      <Said isOwn={isOwn}>
        <p key={reportText(story)} className="af-unfold">
          {reportText(story)}
        </p>
      </Said>
    </>
  );
}

export function VerifyPanel({ story: { log, isOwn }, act }: StepPanelProps) {
  return (
    <>
      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          onClick={() => act({ kind: "decide", decision: "verified" })}
          className={log.length ? "af-button-secondary" : "af-button-primary"}
        >
          Verify report
        </button>
        <button
          type="button"
          onClick={() => act({ kind: "decide", decision: "rejected" })}
          className="af-button-secondary"
        >
          Reject report
        </button>
      </div>
      <Said isOwn={isOwn}>
        {log.length ? (
          <ol reversed start={log.length} className="grid gap-1">
            {log
              .map((_, index) => index)
              .slice(-LOG_LINES)
              .toReversed()
              .map((index) => (
                <li key={index} className="af-unfold not-first:text-muted max-lg:not-first:hidden">
                  {decisionText(log, index)}
                </li>
              ))}
          </ol>
        ) : (
          <p>Go over the photo with the glass, then stamp the report.</p>
        )}
      </Said>
    </>
  );
}

export function PlanPanel({ story: { budget, isOwn }, act }: StepPanelProps) {
  const id = useId();
  const { opened, spent, why } = planFor(budget);
  return (
    <>
      <div className="max-w-md">
        <div className="flex flex-wrap items-end justify-between gap-x-4">
          <label htmlFor={id} className="af-h3">
            Repair budget
          </label>
          <Odometer text={dollars(budget)} className="af-display text-h2" />
        </div>
        <Slider
          id={id}
          value={budget}
          max={MAX_DOLLARS}
          step={DOLLAR_STEP}
          valueText={`${dollars(budget)}, ${opened} of 2 trips open`}
          describedBy={`${id}-why`}
          lampsAt={TRIPS_OPEN_AT}
          onChange={(value) => act({ kind: "budget", dollars: value })}
        />
      </div>
      <Said id={`${id}-why`} isOwn={isOwn} className="min-h-[4.125em] lg:min-h-[4.8em]">
        <p className="font-semibold">
          {dollars(spent)} spent, {opened} of 2 trips open.
        </p>
        <p key={why} className="af-unfold">
          {why}
        </p>
      </Said>
    </>
  );
}
