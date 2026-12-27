import { STATE_DISPLAY, type VerificationState } from "@/lib/barriers";

/** What a barrier goes through, in order. A rejected report leaves this path at the first step. */
const STEPS = [
  "unverified",
  "confirmed",
  "repair_planned",
  "repair_completed",
  "resolved",
] as const satisfies readonly VerificationState[];

/**
 * A barrier's life as a street with a lamp at every step. The lamps up to the current one are
 * lit; without a current step the whole street is lit, to explain the order.
 */
export function Lifecycle({ current }: { readonly current?: VerificationState }) {
  const reached = current ? STEPS.findIndex((step) => step === current) : STEPS.length;
  return (
    <ol className="isolate flex flex-col gap-0 sm:flex-row">
      {STEPS.map((step, index) => {
        const { label, symbol } = STATE_DISPLAY[step];
        const isLit = index <= reached;
        return (
          <li
            key={step}
            aria-current={step === current ? "step" : undefined}
            className="relative flex flex-1 items-center gap-3 pb-6 last:pb-0 sm:flex-col sm:gap-2.5 sm:pb-0 sm:text-center"
          >
            {index > 0 ? (
              // The stretch of street from the step before.
              <span
                aria-hidden="true"
                className={`absolute -z-10 bottom-[calc(100%-0.375rem)] left-[1.1875rem] h-6 w-0.5 sm:top-[1.1875rem] sm:right-1/2 sm:bottom-auto sm:left-[-50%] sm:h-0.5 sm:w-full ${
                  isLit ? "bg-lamp" : "bg-line"
                }`}
              />
            ) : null}
            <span
              aria-hidden="true"
              className={`relative flex size-10 shrink-0 items-center justify-center rounded-full font-display text-small font-extrabold ${
                isLit
                  ? "bg-lamp text-on-lamp shadow-[0_0_22px_rgb(255_185_59/0.45)]"
                  : "bg-raised text-muted ring-1 ring-control ring-inset"
              } ${step === current ? "af-pulse" : ""}`}
            >
              {symbol}
            </span>
            <span className={`text-small font-semibold ${isLit ? "text-ink" : "text-muted"}`}>
              {label}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
