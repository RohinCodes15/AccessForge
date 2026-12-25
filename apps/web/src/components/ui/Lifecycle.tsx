import type { CSSProperties } from "react";
import { ALL, STATE_DISPLAY, type BarrierFilter, type VerificationState } from "@/lib/barriers";
import { LIFECYCLE_STEPS, storedStageIndex } from "./lifecycle-token";

type LifecycleProps = {
  /** The stored state of the record the strip is about; none shows the stages alone. */
  readonly current?: VerificationState | "unknown";
  /** Makes each stage a button that lists only the reports at that stage. */
  readonly filter?: BarrierFilter["state"];
  readonly onFilter?: (state: BarrierFilter["state"]) => void;
  /** Makes the token a button that opens the record. */
  readonly onOpen?: () => void;
};

/**
 * The stages a report goes through, with a small report standing at the stage that is stored for
 * it. It moves there in 400 ms from wherever it is, and nothing here can move it any further.
 */
export function Lifecycle({ current, filter, onFilter, onOpen }: LifecycleProps) {
  const stored = storedStageIndex(current);
  const label = current ? STATE_DISPLAY[current].label : "";
  return (
    <div
      role="group"
      aria-label={onFilter ? "List reports by stage" : "Verification stages in order"}
      className="@container"
    >
      <div className={`relative ${stored >= 0 || onFilter ? "@xs:pt-19" : ""}`}>
        {stored >= 0 ? <Token at={stored} label={label} onOpen={onOpen} /> : null}
        <ol className="isolate flex flex-col @xs:flex-row">
          {LIFECYCLE_STEPS.map((step, index) => {
            const isLit = stored < 0 || index <= stored;
            const stage = <Stage step={step} isLit={isLit} isShown={filter === step} />;
            return (
              <li
                key={step}
                aria-current={step === current ? "step" : undefined}
                className="relative flex h-16 min-w-0 items-center @xs:h-auto @xs:flex-1 @xs:items-start @xs:justify-center"
              >
                {index > 0 ? (
                  // The stretch of street from the step before.
                  <span
                    aria-hidden="true"
                    className={`absolute -z-10 bottom-1/2 left-[1.1875rem] h-16 w-0.5 @xs:top-[1.1875rem] @xs:right-1/2 @xs:bottom-auto @xs:left-[-50%] @xs:h-0.5 @xs:w-full ${
                      isLit ? "bg-lamp" : "bg-line"
                    }`}
                  />
                ) : null}
                {onFilter ? (
                  <button
                    type="button"
                    aria-pressed={filter === step}
                    onClick={() => onFilter(filter === step ? ALL : step)}
                    className={`${STAGE} cursor-pointer touch-manipulation rounded-control`}
                  >
                    {stage}
                  </button>
                ) : (
                  <span className={STAGE}>{stage}</span>
                )}
              </li>
            );
          })}
        </ol>
      </div>
      {current === "rejected" ? (
        <p className="mt-3 text-caption font-semibold text-muted">
          Rejected by a reviewer, so this report stays at the first stage.
        </p>
      ) : null}
    </div>
  );
}

const STAGE =
  "group flex min-w-0 items-center gap-3 text-left @xs:w-full @xs:flex-col @xs:gap-2 @xs:text-center";

function Stage({
  step,
  isLit,
  isShown,
}: {
  readonly step: VerificationState;
  readonly isLit: boolean;
  /** Whether the list shows only this stage. */
  readonly isShown: boolean;
}) {
  const { label, symbol } = STATE_DISPLAY[step];
  return (
    <>
      <span
        aria-hidden="true"
        className={`flex size-10 shrink-0 items-center justify-center rounded-full font-display text-small font-extrabold ${
          isLit
            ? "bg-lamp text-on-lamp shadow-[0_0_22px_rgb(255_185_59/0.45)]"
            : "bg-raised text-muted ring-1 ring-control ring-inset"
        } ${isShown ? "outline-3 outline-offset-2 outline-ink" : ""}`}
      >
        {symbol}
      </span>
      <span
        className={`text-small leading-tight font-semibold @xs:text-caption @xs:leading-tight @lg:text-small ${isLit ? "text-ink" : "text-muted"} ${isShown ? "underline decoration-2 underline-offset-4" : ""} group-[button]:group-hover:underline`}
      >
        {label}
      </span>
    </>
  );
}

function Token({
  at,
  label,
  onOpen,
}: {
  readonly at: number;
  readonly label: string;
  readonly onOpen?: () => void;
}) {
  const picture = (
    // eslint-disable-next-line @next/next/no-img-element -- small and already sized
    <img
      src="/pictures/report-token.webp"
      alt=""
      width={192}
      height={240}
      className="h-16 w-auto"
    />
  );
  const place = {
    "data-testid": "verification-token",
    "data-stage-index": at,
    style: { "--to": at } as CSSProperties,
    className: "af-token",
  };
  return onOpen ? (
    <button type="button" {...place} onClick={onOpen}>
      {picture}
      <span className="sr-only">Open the selected report, stage: {label}</span>
    </button>
  ) : (
    <span aria-hidden="true" {...place}>
      {picture}
    </span>
  );
}
