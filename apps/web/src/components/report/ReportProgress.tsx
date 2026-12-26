import { Check, type LucideIcon } from "lucide-react";
import { usePageFlag } from "@/lib/page-flag";

export type ProgressItem = {
  readonly label: string;
  /** The field focused when the item is chosen. */
  readonly target: string;
  readonly Mark: LucideIcon;
  readonly isDone: boolean;
  /** Shown in the list but left out of the ready count. */
  readonly isOptional?: boolean;
};

function statusText({ isDone, isOptional }: ProgressItem): string {
  if (isOptional) return isDone ? "added" : "not added";
  return isDone ? "done" : "not done yet";
}

/** The first unfinished required step, or null when every required step is done. */
export function nextStep(items: readonly ProgressItem[]): ProgressItem | null {
  return items.find((item) => !item.isOptional && !item.isDone) ?? null;
}

export function readyText(items: readonly ProgressItem[]): string {
  const required = items.filter((item) => !item.isOptional);
  return `${required.filter((item) => item.isDone).length} of ${required.length} ready`;
}

/**
 * The report's steps as lamps along a street that stays under the site bar. Each lamp strikes when
 * its step is done. Not a gate: every lamp is a shortcut to its field, and the submit button still
 * checks everything. Not a live region either, so typing stays quiet.
 */
export function ReportProgress({ items }: { readonly items: readonly ProgressItem[] }) {
  usePageFlag("steps");
  return (
    <div
      // The dark behind it hides what scrolls through the gap below the site bar.
      className="sticky top-[4.75rem] z-20 before:absolute before:inset-x-0 before:-top-6 before:bottom-1/3 before:bg-canvas sm:top-[5.25rem]"
    >
      <nav
        aria-label="Report checklist"
        className="af-glass flex items-center gap-3 rounded-full px-2 py-1.5 sm:gap-6 sm:pr-7"
      >
        <ol className="flex flex-1 items-center">
          {items.map((item, index) => (
            <li key={item.target} className="relative flex flex-auto items-center last:flex-none">
              <button
                type="button"
                onClick={() => document.getElementById(item.target)?.focus()}
                className="group relative z-1 flex min-h-11 items-center gap-2.5 rounded-full text-left text-small font-semibold text-ink lg:pr-3"
              >
                <Lamp item={item} />
                <span className="sr-only lg:not-sr-only lg:whitespace-nowrap">{item.label}</span>
                <span className="sr-only">, {statusText(item)}</span>
              </button>
              {index < items.length - 1 ? (
                <span
                  aria-hidden="true"
                  className="relative mx-0.5 h-1 min-w-1.5 flex-1 sm:mx-1 overflow-hidden rounded-full bg-ink/15"
                >
                  <span
                    className={`absolute inset-0 origin-left bg-lamp transition-transform duration-500 ease-out-long ${item.isDone ? "" : "scale-x-0"}`}
                  />
                </span>
              ) : null}
            </li>
          ))}
        </ol>
        {/* On the narrowest phones the lamps need the whole bar, and show the same by themselves. */}
        <p className="pr-2.5 text-caption font-bold whitespace-nowrap text-ink tabular-nums max-[23rem]:sr-only sm:pr-0 sm:text-small">
          {readyText(items)}
        </p>
      </nav>
    </div>
  );
}

function Lamp({ item: { Mark, isDone } }: { readonly item: ProgressItem }) {
  return (
    <span
      aria-hidden="true"
      className="relative flex size-9 shrink-0 sm:size-10 items-center justify-center rounded-full bg-raised text-muted ring-1 ring-control transition-transform duration-300 ease-spring ring-inset group-hover:scale-108 group-active:scale-95"
    >
      <Mark className="size-5" />
      {isDone ? (
        <span className="af-strike absolute inset-0 flex items-center justify-center rounded-full bg-lamp text-on-lamp shadow-[0_0_24px_rgb(255_185_59/0.6)]">
          <Check className="af-spring-in size-5" strokeWidth={3.5} />
        </span>
      ) : null}
    </span>
  );
}
