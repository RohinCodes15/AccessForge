import { MapPin } from "lucide-react";
import type { FormEvent, ReactNode, Ref } from "react";
import type { StopKey } from "@/components/planner/CityRoute";
import { ActionButton, type ActionStatus } from "@/components/ui/ActionButton";
import { ChoiceChips } from "@/components/ui/Chips";
import type { Trip } from "@/lib/city-planning";
import {
  DATASETS,
  DATASET_LABELS,
  citySlug,
  isCityDataset,
  type Dataset,
  type Plan,
} from "@/lib/planning-api";
import { profileLabel } from "@/lib/routing-api";
import { homeLabel, placeLabel, tripEnds } from "@/lib/trips";
import { Traveler } from "@/components/ui/Traveler";

const BUDGET_ERROR_ID = "route-budget-error";

export type TripChoice = Trip & { readonly profile: string };

/** Everything a route check asks for. The two ends can also be picked on the map beside it. */
export function TripForm({
  dataset,
  onDatasetChange,
  plan,
  choice,
  onChoose,
  active,
  onActiveChange,
  budget,
  onBudgetChange,
  budgetError,
  budgetRef,
  status,
  canCheck,
  onSubmit,
  children,
}: {
  readonly dataset: Dataset;
  readonly onDatasetChange: (dataset: Dataset) => void;
  /** Missing while the network loads. */
  readonly plan: Plan | undefined;
  readonly choice: TripChoice;
  readonly onChoose: (choice: Partial<TripChoice>) => void;
  /** Which end the next click on the map sets. */
  readonly active: StopKey;
  readonly onActiveChange: (key: StopKey) => void;
  readonly budget: string;
  readonly onBudgetChange: (budget: string) => void;
  readonly budgetError: string;
  readonly budgetRef: Ref<HTMLInputElement>;
  readonly status: ActionStatus;
  readonly canCheck: boolean;
  readonly onSubmit: (event: FormEvent) => void;
  /** Problems with the choice, under the button. */
  readonly children?: ReactNode;
}) {
  const hasMap = citySlug(dataset) !== null;
  const ends = plan ? tripEnds(plan) : { origins: [], destinations: [] };
  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-5 p-5 sm:p-7">
      <div className="af-label">
        <label htmlFor="route-dataset">Network</label>
        <select
          id="route-dataset"
          className="af-select"
          value={dataset}
          onChange={(event) => onDatasetChange(event.target.value as Dataset)}
        >
          {DATASETS.map((key) => (
            <option key={key} value={key}>
              {DATASET_LABELS[key]}
            </option>
          ))}
        </select>
      </div>
      {plan?.network.profiles.length ? (
        <ChoiceChips
          legend="Traveler"
          options={plan.network.profiles.map(({ id }) => ({
            value: id,
            label: profileLabel(id),
            icon: <Traveler profileId={id} className="h-7 w-5" />,
          }))}
          value={choice.profile}
          onChange={(profile) => onChoose({ profile })}
        />
      ) : null}
      <EndSelect
        id="route-origin"
        letter="A"
        label="Start"
        value={choice.origin}
        isDisabled={!plan}
        isNextOnMap={hasMap && active === "start"}
        onFocus={() => onActiveChange("start")}
        onChange={(origin) => onChoose({ origin })}
        options={ends.origins.map((home) => [home.id, homeLabel(plan!.network, home)])}
      />
      <EndSelect
        id="route-destination"
        letter="B"
        label="End"
        value={choice.destination}
        isDisabled={!plan}
        isNextOnMap={hasMap && active === "end"}
        onFocus={() => onActiveChange("end")}
        onChange={(destination) => onChoose({ destination })}
        options={ends.destinations.map((place) => [place.id, placeLabel(plan!.network, place)])}
      />
      <label className="af-label">
        {isCityDataset(dataset) ? "Repair budget (USD)" : "Repair budget (cost units)"}
        <input
          id="route-budget"
          inputMode="decimal"
          className="af-input"
          value={budget}
          ref={budgetRef}
          aria-invalid={budgetError ? true : undefined}
          aria-describedby={budgetError ? BUDGET_ERROR_ID : undefined}
          onChange={(event) => onBudgetChange(event.target.value)}
        />
      </label>
      {budgetError ? (
        <p id={BUDGET_ERROR_ID} role="alert" className="-mt-2 font-semibold text-blocked">
          {budgetError}
        </p>
      ) : null}
      <ActionButton
        type="submit"
        disabled={!canCheck}
        status={status}
        pendingLabel="Checking…"
        successLabel="Route checked"
        errorLabel="Check failed"
        className="mt-auto w-full"
      >
        Check route
      </ActionButton>
      {children}
    </form>
  );
}

function EndSelect({
  id,
  letter,
  label,
  value,
  isDisabled,
  isNextOnMap,
  onFocus,
  onChange,
  options,
}: {
  readonly id: string;
  readonly letter: string;
  readonly label: string;
  readonly value: string;
  readonly isDisabled: boolean;
  readonly isNextOnMap: boolean;
  readonly onFocus: () => void;
  readonly onChange: (id: string) => void;
  readonly options: readonly (readonly [id: string, label: string])[];
}) {
  return (
    <div className="af-label min-w-0">
      <span className="flex min-h-7 items-center gap-2.5">
        <span
          aria-hidden="true"
          className="grid size-7 place-items-center rounded-full bg-ink text-small font-extrabold text-abyss"
        >
          {letter}
        </span>
        <label htmlFor={id}>{label}</label>
        {isNextOnMap ? (
          <span className="ml-auto flex items-center gap-1.5 text-caption font-semibold text-accent">
            <MapPin aria-hidden="true" className="size-4" />
            Or pick on the map
          </span>
        ) : null}
      </span>
      <select
        id={id}
        className="af-select"
        value={value}
        disabled={isDisabled}
        onFocus={onFocus}
        onChange={(event) => onChange(event.target.value)}
      >
        {options.map(([option, text]) => (
          <option key={option} value={option}>
            {text}
          </option>
        ))}
      </select>
    </div>
  );
}
