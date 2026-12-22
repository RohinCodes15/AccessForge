import { useId, type ReactNode } from "react";

export type ChipOption<Value extends string> = {
  readonly value: Value;
  readonly label: string;
  readonly icon?: ReactNode;
};

type ChoiceChipsProps<Value extends string> = {
  readonly legend: string;
  readonly options: readonly ChipOption<Value>[];
  /** Empty when nothing is picked yet. */
  readonly value: Value | "";
  readonly onChange: (value: Value) => void;
  readonly describedBy?: string;
};

/** Pick one of a few: a radio group drawn as chips. Arrow keys move between them. */
export function ChoiceChips<Value extends string>(props: ChoiceChipsProps<Value>) {
  return (
    <fieldset className="min-w-0" aria-describedby={props.describedBy}>
      <legend className="mb-2 text-small font-semibold text-ink">{props.legend}</legend>
      <div className="flex flex-wrap gap-2">
        <Options {...props} />
      </div>
    </fieldset>
  );
}

/** The same chips without a box or a visible legend, to share a row with other filters. */
export function InlineChoiceChips<Value extends string>(
  props: ChoiceChipsProps<Value> & { readonly chipClassName?: string },
) {
  return (
    <div role="radiogroup" aria-label={props.legend} className="contents">
      <Options {...props} />
    </div>
  );
}

function Options<Value extends string>({
  options,
  value,
  onChange,
  chipClassName = "",
}: ChoiceChipsProps<Value> & { readonly chipClassName?: string }) {
  const name = useId();
  return options.map((option) => (
    <label key={option.value} className={`af-chip ${chipClassName}`}>
      <input
        type="radio"
        name={name}
        value={option.value}
        checked={option.value === value}
        onChange={() => onChange(option.value)}
        className="sr-only"
      />
      {option.icon}
      {option.label}
    </label>
  ));
}

/** One chip that turns on and off by itself. */
export function ToggleChip({
  children,
  isOn,
  onToggle,
  label,
}: {
  readonly children: ReactNode;
  readonly isOn: boolean;
  readonly onToggle: (isOn: boolean) => void;
  /** The accessible name, when the visible text is not enough. */
  readonly label?: string;
}) {
  return (
    <label className="af-chip">
      <input
        type="checkbox"
        aria-label={label}
        checked={isOn}
        onChange={(event) => onToggle(event.target.checked)}
        className="sr-only"
      />
      {children}
    </label>
  );
}
