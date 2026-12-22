import { useId, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";

type Segment<Value extends string> = {
  readonly value: Value;
  readonly label: string;
  readonly icon?: ReactNode;
};
type SegmentsProps<Value extends string> = {
  /** What the choice is about, for screen readers. */
  readonly label: string;
  readonly segments: readonly Segment<Value>[];
  readonly value: Value;
  readonly onChange: (value: Value) => void;
  readonly className?: string;
};

function Thumb({ count, selected }: { readonly count: number; readonly selected: number }) {
  return (
    <span
      aria-hidden="true"
      className="af-segment-thumb"
      style={{ "--segments": count, "--selected": selected } as CSSProperties}
    />
  );
}

/** One of two to four states, with a lit thumb that slides to the chosen one. */
export function Segments<Value extends string>({
  label,
  segments,
  value,
  onChange,
  className = "",
}: SegmentsProps<Value>) {
  const name = useId();
  return (
    <fieldset className={`min-w-0 ${className}`}>
      <legend className="sr-only">{label}</legend>
      <div className="af-segments">
        <Thumb
          count={segments.length}
          selected={segments.findIndex((segment) => segment.value === value)}
        />
        {segments.map((segment) => (
          <label key={segment.value} className="af-segment">
            <input
              type="radio"
              name={name}
              value={segment.value}
              checked={segment.value === value}
              onChange={() => onChange(segment.value)}
              className="sr-only"
            />
            {segment.icon}
            {segment.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

const STEP_KEYS: Readonly<Record<string, number>> = { ArrowRight: 1, ArrowLeft: -1 };

export function tabIds(idPrefix: string, value: string) {
  return { tab: `${idPrefix}-tab-${value}`, panel: `${idPrefix}-panel-${value}` } as const;
}

/**
 * The same control as tabs. Arrow keys, Home and End move between them. The caller renders the
 * panels with the ids from `tabIds` and role="tabpanel".
 */
export function Tabs<Value extends string>({
  label,
  segments,
  value,
  onChange,
  className = "",
  idPrefix,
}: SegmentsProps<Value> & { readonly idPrefix: string }) {
  const selected = segments.findIndex((segment) => segment.value === value);

  function moveWithKeys(event: KeyboardEvent) {
    const last = segments.length - 1;
    const step = STEP_KEYS[event.key];
    const next =
      event.key === "Home"
        ? 0
        : event.key === "End"
          ? last
          : step
            ? (selected + step + segments.length) % segments.length
            : -1;
    const segment = segments[next];
    if (!segment) return;
    event.preventDefault();
    onChange(segment.value);
    document.getElementById(tabIds(idPrefix, segment.value).tab)?.focus();
  }

  return (
    <div
      role="tablist"
      aria-label={label}
      onKeyDown={moveWithKeys}
      className={`af-segments ${className}`}
    >
      <Thumb count={segments.length} selected={selected} />
      {segments.map((segment) => {
        const ids = tabIds(idPrefix, segment.value);
        const isSelected = segment.value === value;
        return (
          <button
            key={segment.value}
            type="button"
            role="tab"
            id={ids.tab}
            aria-selected={isSelected}
            aria-controls={ids.panel}
            tabIndex={isSelected ? 0 : -1}
            onClick={() => onChange(segment.value)}
            className="af-segment"
          >
            {segment.icon}
            {segment.label}
          </button>
        );
      })}
    </div>
  );
}
