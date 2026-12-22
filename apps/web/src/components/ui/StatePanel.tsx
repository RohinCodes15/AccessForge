import { RotateCw } from "lucide-react";
import type { ReactNode, Ref } from "react";
import { StreetScene, type StreetSceneKind } from "./StreetScene";

/**
 * What a page shows instead of its content: nothing here yet, something went wrong, or no such
 * page. Says what happened and what to do next. On an error, reaching for Retry relights the lamp.
 */
export function StatePanel({
  kind,
  title,
  headingLevel: Heading = "h2",
  children,
  onRetry,
  retryLabel = "Retry",
  action,
  isBare = false,
  className = "",
  ref,
}: {
  readonly kind: StreetSceneKind;
  readonly title: string;
  readonly headingLevel?: "h1" | "h2" | "h3";
  readonly children?: ReactNode;
  readonly onRetry?: () => void;
  readonly retryLabel?: string;
  readonly action?: ReactNode;
  /** Without a card of its own, for use inside a panel. */
  readonly isBare?: boolean;
  readonly className?: string;
  /** For a panel that takes the focus when it appears. */
  readonly ref?: Ref<HTMLDivElement>;
}) {
  return (
    <div
      ref={ref}
      tabIndex={ref ? -1 : undefined}
      role={kind === "error" ? "alert" : undefined}
      className={`af-state flex flex-col items-center gap-5 text-center ${isBare ? "px-4 py-6" : "af-card px-6 py-10"} ${className}`}
    >
      <StreetScene kind={kind} />
      <div className="max-w-md">
        <Heading className="af-h3">{title}</Heading>
        {children ? <div className="mt-2 text-balance text-muted">{children}</div> : null}
      </div>
      {onRetry || action ? (
        <div className="flex flex-wrap items-center justify-center gap-3">
          {onRetry ? (
            <button type="button" onClick={onRetry} className="af-button-primary">
              <RotateCw aria-hidden="true" className="size-5" />
              {retryLabel}
            </button>
          ) : null}
          {action}
        </div>
      ) : null}
    </div>
  );
}
