"use client";

import type { ComponentProps, MouseEvent, ReactNode } from "react";
import { Check, CircleAlert, LoaderCircle } from "lucide-react";
import { ConfettiBurst } from "./ConfettiBurst";

export type ActionStatus = "idle" | "pending" | "success" | "error";
const STATUSES: readonly ActionStatus[] = ["idle", "pending", "success", "error"];

type ActionButtonProps = Omit<ComponentProps<"button">, "children"> & {
  readonly children: ReactNode;
  readonly status: ActionStatus;
  readonly pendingLabel: string;
  readonly successLabel: string;
  readonly errorLabel: string;
};

/**
 * A button that says how its action is going: a spinner while it runs, then a tick with a burst of
 * confetti, or a shake. Drive `status` with useActionStatus.
 */
export function ActionButton({
  children,
  status,
  pendingLabel,
  successLabel,
  errorLabel,
  className = "",
  onClick,
  ...props
}: ActionButtonProps) {
  const labels: Record<ActionStatus, ReactNode> = {
    idle: children,
    pending: (
      <>
        <LoaderCircle
          aria-hidden="true"
          className={`size-5 ${status === "pending" ? "animate-spin" : ""}`}
        />
        {pendingLabel}
      </>
    ),
    success: (
      <>
        <Check aria-hidden="true" className="af-spring-in size-5" strokeWidth={3} />
        {successLabel}
      </>
    ),
    error: (
      <>
        <CircleAlert aria-hidden="true" className="size-5" />
        {errorLabel}
      </>
    ),
  };

  function handleClick(event: MouseEvent<HTMLButtonElement>) {
    // Still focusable while it runs, so the keyboard keeps its place, but it cannot run twice.
    if (status === "pending") event.preventDefault();
    else onClick?.(event);
  }

  return (
    <>
      {/* Outside the button, so it is not read twice as part of its name. */}
      <span aria-live="polite" className="sr-only">
        {status === "pending" && pendingLabel}
        {status === "success" && successLabel}
        {status === "error" && errorLabel}
      </span>
      <button
        type="button"
        aria-busy={status === "pending" || undefined}
        aria-disabled={status === "pending" || undefined}
        data-status={status}
        onClick={handleClick}
        className={`af-button-primary ${status === "error" ? "af-shake" : ""} ${className}`}
        {...props}
      >
        {status === "success" ? <ConfettiBurst className="size-56" /> : null}
        {/* All labels share one cell, so the button is as wide as its longest and never resizes. */}
        <span className="grid">
          {STATUSES.map((name) => (
            <span
              key={name}
              aria-hidden={name !== status}
              className={`col-start-1 row-start-1 inline-flex items-center justify-center gap-2 transition-[opacity,transform] duration-200 ease-out ${
                name === status ? "" : "translate-y-2 opacity-0"
              }`}
            >
              {labels[name]}
            </span>
          ))}
        </span>
      </button>
    </>
  );
}
