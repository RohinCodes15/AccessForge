import { MAX_SEVERITY, type Severity } from "@/lib/barriers";
import { SEVERITY_FILLS } from "@/lib/tones";

const STEPS = [1, 2, 3, 4, 5] as const satisfies readonly Severity[];

/** Severity as its number and a rising row of bars. The words are read out once. */
export function SeverityMeter({ severity }: { readonly severity: Severity | null }) {
  if (severity === null) return <span className="text-muted">Not rated</span>;
  return (
    <span className="inline-flex items-end gap-2">
      <span className="sr-only">{`${severity} of ${MAX_SEVERITY}`}</span>
      <span aria-hidden="true" className="af-display text-h3 leading-none">
        {severity}
      </span>
      <span aria-hidden="true" className="flex h-5 items-end gap-1">
        {STEPS.map((step) => (
          <span
            key={step}
            className={`w-1.5 rounded-full ${step <= severity ? SEVERITY_FILLS[severity] : "bg-ink/20"}`}
            style={{ height: `${28 + step * 14}%` }}
          />
        ))}
      </span>
    </span>
  );
}
