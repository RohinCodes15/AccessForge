import { BarrierIcon } from "@/components/ui/Icon";
import { InlineChoiceChips, type ChipOption } from "@/components/ui/Chips";
import {
  ALL,
  BARRIER_TYPES,
  BARRIER_TYPE_LABELS,
  STATE_DISPLAY,
  VERIFICATION_STATES,
  type BarrierFilter,
  type VerificationState,
} from "@/lib/barriers";

type BarrierFiltersProps = {
  readonly filter: BarrierFilter;
  readonly onChange: (filter: BarrierFilter) => void;
};

const TYPE_OPTIONS: readonly ChipOption<BarrierFilter["type"]>[] = [
  { value: ALL, label: "All types" },
  ...BARRIER_TYPES.map((type) => ({
    value: type,
    label: BARRIER_TYPE_LABELS[type],
    icon: <BarrierIcon type={type} className="-my-1 -ml-1 size-7" />,
  })),
];

const COMPACT_CHIP = "min-h-10 gap-1.5 px-3 text-caption lg:min-h-9";

/** The type chips carry the same pictures as the markers, so they also explain the map. */
export function BarrierFilters({ filter, onChange }: BarrierFiltersProps) {
  return (
    <div className="flex flex-wrap gap-1.5">
      <InlineChoiceChips
        legend="Barrier type"
        options={TYPE_OPTIONS}
        value={filter.type}
        onChange={(type) => onChange({ ...filter, type })}
        chipClassName={COMPACT_CHIP}
      />
      <select
        aria-label="Verification status"
        className={`af-chip af-chip-select ${COMPACT_CHIP}`}
        data-chosen={filter.state === ALL ? undefined : ""}
        value={filter.state}
        onChange={(event) =>
          onChange({ ...filter, state: event.target.value as VerificationState | typeof ALL })
        }
      >
        <option value={ALL}>All statuses</option>
        {VERIFICATION_STATES.map((state) => (
          <option key={state} value={state}>
            {STATE_DISPLAY[state].label}
          </option>
        ))}
      </select>
    </div>
  );
}
