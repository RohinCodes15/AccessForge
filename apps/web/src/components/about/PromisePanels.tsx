"use client";

import { useRef, type FormEvent } from "react";
import { FieldError } from "@/components/report/ReportField";
import { Badge } from "@/components/ui/Badge";
import { Switch } from "@/components/ui/Switch";
import { HOUSES, LISTED, type Act, type Examples } from "./promise-state";

// The controls of the five examples. They do all that can be done in the 3D picture, which is hidden
// from assistive tech, and say in words what comes of it.

export type PanelProps = {
  readonly examples: Examples;
  readonly act: (act: Act) => void;
  /** The device asks for less motion. */
  readonly isStill: boolean;
  /** There is no moving street, only a picture of each example. */
  readonly isFlat: boolean;
};

const CHOICE =
  "flex min-h-11 w-full items-center gap-3 rounded-control border border-control bg-surface px-3 py-2 text-left transition-colors hover:bg-raised aria-pressed:border-primary aria-pressed:bg-raised";

export function ListPanel({ examples, act }: PanelProps) {
  return (
    <>
      <p className="text-muted">A made-up map. Its three pins are the three rows of this list.</p>
      <ol aria-label="Barriers on the example map" className="w-full max-w-sm space-y-2">
        {LISTED.map(({ what, where }, index) => (
          <li key={what}>
            <button
              type="button"
              aria-pressed={examples.chosen === index}
              onClick={() => act({ kind: "choose", index })}
              className={CHOICE}
            >
              <span
                aria-hidden="true"
                className="grid size-7 shrink-0 place-items-center rounded-full bg-primary font-display text-small font-extrabold text-on-primary"
              >
                {index + 1}
              </span>
              <span>
                <span className="block font-semibold">{what}</span>
                <span className="block text-small text-muted">{where}</span>
              </span>
            </button>
          </li>
        ))}
      </ol>
    </>
  );
}

export function KeyboardPanel({ examples, act }: PanelProps) {
  return (
    <>
      <p className="text-muted">
        Press <kbd className="font-semibold text-ink">Tab</kbd> to move the ring and{" "}
        <kbd className="font-semibold text-ink">Enter</kbd> to switch the lights.
      </p>
      <div role="group" aria-label="House lights" className="flex flex-wrap gap-3">
        {HOUSES.map((house, index) => (
          <button
            key={house}
            type="button"
            aria-pressed={examples.lit[index]}
            onFocus={() => act({ kind: "focus", index })}
            onClick={() => act({ kind: "press", index })}
            className="af-button-secondary"
          >
            {house}
            <span aria-hidden="true" className="ml-2 text-small font-normal text-muted">
              {examples.lit[index] ? "on" : "off"}
            </span>
          </button>
        ))}
      </div>
    </>
  );
}

export function ColorPanel({ examples, act }: PanelProps) {
  return (
    <>
      <p className="text-muted">Each sign has its own shape, icon, and word as well.</p>
      <div
        className={`flex flex-wrap gap-2 transition-[filter] ${examples.isGrey ? "grayscale" : ""}`}
      >
        <Badge label="Verified" tone="success" />
        <Badge label="Pending" tone="warning" />
        <Badge label="Modeled" tone="modeled" />
      </div>
      <Switch isOn={examples.isGrey} onToggle={(isOn) => act({ kind: "grey", isOn })}>
        Take the color away
      </Switch>
    </>
  );
}

export function MotionPanel({ examples, act, isStill, isFlat }: PanelProps) {
  if (isStill)
    return <p className="text-muted">Your device asks for less motion, so nothing here moves.</p>;
  return (
    <>
      <p className={`text-muted ${isFlat ? "" : "pinned:hidden"}`}>
        Your device does not ask for less motion. The picture here is still because this window is
        too short, or because this browser cannot draw it moving.
      </p>
      {isFlat ? null : (
        <div className="hidden flex-col items-start gap-5 pinned:flex">
          <p className="text-muted">
            Your device does not ask for less motion, so things here move.
          </p>
          <Switch isOn={examples.isCalm} onToggle={(isOn) => act({ kind: "calm", isOn })}>
            Try this example with less motion
          </Switch>
          <button
            type="button"
            onClick={() => act({ kind: "ride" })}
            className="af-button-secondary"
          >
            Send the traveler across
          </button>
        </div>
      )}
    </>
  );
}

const FIELD = "example-barrier";

export function ErrorPanel({ examples, act }: PanelProps) {
  const field = useRef<HTMLInputElement>(null);
  const { text, result } = examples;
  const isWrong = result === "error";
  const send = (event: FormEvent) => {
    event.preventDefault();
    act({ kind: "send" });
    // As in the real forms: the reader lands on the field, and hears what is wrong with it.
    if (!text.trim()) field.current?.focus();
  };
  return (
    <form noValidate onSubmit={send} aria-label="Example form" className="w-full space-y-4">
      <p className="text-muted">Send it empty to hear the error. Nothing you type here is sent.</p>
      <div>
        <label htmlFor={FIELD} className="font-bold">
          What is in the way?
        </label>
        <input
          ref={field}
          id={FIELD}
          value={text}
          autoComplete="off"
          maxLength={80}
          onChange={(event) => act({ kind: "type", text: event.target.value })}
          aria-invalid={isWrong}
          aria-describedby={isWrong ? `${FIELD}-error` : undefined}
          className="af-input mt-2"
        />
        {/* Live, because Enter in the field leaves the focus where it was, which says nothing. */}
        <div aria-live="polite">
          <FieldError id={`${FIELD}-error`} error={isWrong ? "Describe the barrier." : undefined} />
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-4">
        <button type="submit" className="af-button-secondary">
          Send the example
        </button>
        <p role="status" className="font-semibold text-success">
          {result === "fine" ? "No errors." : ""}
        </p>
      </div>
    </form>
  );
}
