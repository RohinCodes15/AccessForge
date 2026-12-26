"use client";

import { Check } from "lucide-react";
import { ProgressRing } from "@/components/ui/ProgressRing";
import { nextStep, readyText, type ProgressItem } from "./ReportProgress";

// Beside the submit button at every width: the one live region for step progress, so a screen
// reader hears "2 of 4 ready" as steps finish. The Next link only moves focus when chosen.
export function StepStatus({ items }: { readonly items: readonly ProgressItem[] }) {
  const next = nextStep(items);
  const required = items.filter((item) => !item.isOptional);
  const done = required.filter((item) => item.isDone).length;
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-small">
      {/* The count as a picture; the sentence beside it says the same. */}
      <span aria-hidden="true" className="inline-flex">
        <ProgressRing
          done={done}
          total={required.length}
          label={readyText(items)}
          className="size-11"
        >
          {next ? done : <Check className="af-spring-in size-5 text-primary" strokeWidth={3.5} />}
        </ProgressRing>
      </span>
      <p aria-live="polite" aria-atomic="true" className="font-semibold text-ink tabular-nums">
        {readyText(items)}.{next ? null : " Ready to submit."}
      </p>
      {next ? (
        <a
          href={`#${next.target}`}
          className="af-link inline-flex min-h-11 items-center"
          onClick={(event) => {
            event.preventDefault();
            document.getElementById(next.target)?.focus();
          }}
        >
          Next: {next.label}
        </a>
      ) : null}
    </div>
  );
}
