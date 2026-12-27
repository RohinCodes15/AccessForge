import { Check, Clock, Info, Minus, PencilRuler, type LucideIcon } from "lucide-react";

export type BadgeTone = "neutral" | "info" | "success" | "warning" | "modeled";

// Evidence vocabulary: success = observed or verified, warning = not checked yet, modeled = an
// estimate. Each tone has its own icon, and modeled also has a dashed edge, so an estimate never
// looks like observed evidence even without colour.
const TONES: Record<BadgeTone, { readonly className: string; readonly Mark: LucideIcon }> = {
  neutral: { className: "bg-ink/8 text-ink", Mark: Minus },
  info: { className: "bg-info-soft text-info", Mark: Info },
  success: { className: "bg-success-soft text-success", Mark: Check },
  warning: { className: "bg-warning-soft text-warning", Mark: Clock },
  modeled: {
    className: "border border-dashed border-modeled bg-modeled-soft text-modeled",
    Mark: PencilRuler,
  },
};

/** A status in words. The text always carries the meaning (WCAG 1.4.1). */
export function Badge({
  label,
  symbol,
  tone = "neutral",
}: {
  readonly label: string;
  /** The character that says the same on a map marker. It takes the icon's place. */
  readonly symbol?: string;
  readonly tone?: BadgeTone;
}) {
  const { className, Mark } = TONES[tone];
  return (
    <span
      className={`inline-flex min-h-7 items-center gap-1.5 rounded-full px-2.5 text-caption font-bold ${className}`}
    >
      {symbol ? (
        <span
          aria-hidden="true"
          className="-ml-1 grid size-4.5 shrink-0 place-items-center rounded-full bg-ink leading-none font-extrabold text-well"
        >
          {symbol}
        </span>
      ) : (
        <Mark aria-hidden="true" className="size-3.5 shrink-0" strokeWidth={2.75} />
      )}
      {label}
    </span>
  );
}
