import { IconTile } from "@/components/ui/Icon";
import { Odometer } from "@/components/ui/Odometer";
import { PLACE_DRAWINGS } from "@/lib/drawings";
import { PLACE_TONES } from "@/lib/tones";
import { DESTINATION_TYPES, type DestinationTypeId } from "./place-types";
import type { PlaceTypes } from "./use-place-types";

export type PlaceFiltersProps = Omit<PlaceTypes, "setPlaces">;

// Each kind of place is a light switch: pressed shows it on the map. A switched-off type keeps its
// count, but its knob moves and its name is struck through, so the state never rests on colour
// alone (WCAG 1.4.1).
export function PlaceFilters({
  places,
  hiddenTypes,
  onToggleType,
  onShowOnlyType,
  onShowAllTypes,
}: PlaceFiltersProps) {
  const shownCount = DESTINATION_TYPES.length - hiddenTypes.length;
  return (
    <div>
      <div className="flex items-center justify-between gap-3">
        <h3 className="af-h3">Places people travel to</h3>
        <button
          type="button"
          onClick={onShowAllTypes}
          disabled={hiddenTypes.length === 0}
          className="af-button-secondary min-h-9 shrink-0 px-3.5 text-caption"
        >
          Show all
        </button>
      </div>
      <p className="mt-1.5 text-small text-muted">
        Counts show places in the current map view. Zoomed out, some are left out.
      </p>
      <ul
        aria-label="Place types on the map"
        className="mt-4 grid gap-1 sm:grid-cols-2 lg:grid-cols-1"
      >
        {DESTINATION_TYPES.map((type) => (
          <PlaceSwitch
            key={type.id}
            id={type.id}
            label={type.label}
            count={places[type.id]}
            isShown={!hiddenTypes.includes(type.id)}
            onToggle={() => onToggleType(type.id)}
            onShowOnly={() => onShowOnlyType(type.id)}
          />
        ))}
      </ul>
      <p className="mt-3 min-h-11 text-small text-muted" aria-live="polite">
        {shownCount === DESTINATION_TYPES.length
          ? "Press a type to hide it from the map, or Only to show it alone."
          : `Showing ${shownCount} of ${DESTINATION_TYPES.length} place types on the map.`}
        <span className="hidden [@media(hover:hover)]:inline">
          {" "}
          Point at a coloured place to see its name and the nearest reported barrier.
        </span>
      </p>
    </div>
  );
}

type PlaceSwitchProps = {
  readonly id: DestinationTypeId;
  readonly label: string;
  readonly count: number;
  readonly isShown: boolean;
  readonly onToggle: () => void;
  readonly onShowOnly: () => void;
};

function PlaceSwitch({ id, label, count, isShown, onToggle, onShowOnly }: PlaceSwitchProps) {
  return (
    <li className="af-row flex items-center gap-1 pr-1">
      <button
        type="button"
        aria-pressed={isShown}
        onClick={onToggle}
        className="af-switch min-w-0 flex-1 gap-3 rounded-control p-2 text-left"
      >
        <IconTile
          drawing={PLACE_DRAWINGS[id]}
          tone={isShown ? PLACE_TONES[id] : "text-muted"}
          className={`size-11 ${isShown ? "" : "opacity-60 grayscale"}`}
        />
        {/* The name comes from the visible text plus hidden words: "Healthcare, 12 in this view". */}
        <span className={`flex-1 ${isShown ? "" : "text-muted line-through decoration-2"}`}>
          {label}
        </span>
        <span className="sr-only">{`, ${count} in this view`}</span>
        <span aria-hidden="true" className="af-display text-h3">
          <Odometer text={String(count)} />
        </span>
        <span aria-hidden="true" data-track="" />
      </button>
      <button
        type="button"
        aria-label={`Show only ${label}`}
        onClick={onShowOnly}
        className="min-h-11 rounded-control px-3 text-small font-semibold text-primary hover:underline"
      >
        Only
      </button>
    </li>
  );
}
