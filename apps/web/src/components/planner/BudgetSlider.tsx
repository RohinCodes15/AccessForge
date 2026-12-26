"use client";

import { Odometer } from "@/components/ui/Odometer";
import { Slider } from "@/components/ui/Slider";
import { DOLLAR_STEP, MAX_DOLLARS, formatDollars } from "@/lib/city-planning";
import type { SavedNote } from "@/lib/planning-api";

const ID = "city-budget";
const NOTE_ID = `${ID}-note`;
/** Room for about this many dollar labels, even on a phone. */
const MOST_LABELS = 5;
const LABEL_STEPS = [5_000, 10_000, 20_000, 50_000];

function labelsUpTo(max: number): readonly number[] {
  const step =
    LABEL_STEPS.find((dollars) => max / dollars < MOST_LABELS) ?? Math.ceil(max / MOST_LABELS);
  return Array.from({ length: Math.floor(max / step) + 1 }, (_, index) => index * step);
}

/** What comes next, so there is always a next lamp to reach for. */
function nextStepText(steps: SavedNote["steps"], dollars: number): string {
  const next = steps.find(({ cost }) => cost > dollars);
  if (!next) return "All lamps are lit: this is the largest plan worked out for this city.";
  return `${formatDollars(next.cost - dollars)} more and the plan grows to ${next.repairs} ${
    next.repairs === 1 ? "repair" : "repairs"
  }.`;
}

/** The repair budget. Each street lamp above it is a budget at which the plan gains a repair. */
export function BudgetSlider({
  dollars,
  max = MAX_DOLLARS,
  steps = [],
  onChange,
}: {
  readonly dollars: number;
  readonly max?: number;
  /** Known only for saved plans; the live service answers one budget at a time. */
  readonly steps?: SavedNote["steps"];
  readonly onChange: (dollars: number) => void;
}) {
  function change(next: number) {
    const lit = (budget: number) => steps.filter(({ cost }) => cost <= budget).length;
    // A tick in the hand as a lamp comes on, on phones that can.
    if (lit(next) > lit(dollars)) navigator.vibrate?.(12);
    onChange(next);
  }
  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-2">
        <label htmlFor={ID} className="flex flex-wrap items-baseline gap-x-4 text-ink">
          <span className="af-h3">Repair budget</span>
          <output
            htmlFor={ID}
            className="af-figure text-[clamp(2.25rem,1.9rem+1.4vw,3.25rem)] text-primary"
          >
            <Odometer text={formatDollars(dollars)} />
          </output>
        </label>
        {steps.length ? (
          <p className="pb-1 font-semibold text-ink">{nextStepText(steps, dollars)}</p>
        ) : null}
      </div>
      <Slider
        id={ID}
        value={dollars}
        max={max}
        step={DOLLAR_STEP}
        valueText={formatDollars(dollars)}
        describedBy={NOTE_ID}
        lampsAt={steps.map(({ cost }) => cost)}
        onChange={change}
      />
      <div aria-hidden="true" className="relative mx-6 mt-1 h-6 text-caption text-muted">
        {labelsUpTo(max).map((label) => (
          <span
            key={label}
            style={{ left: `${(label / max) * 100}%` }}
            className="absolute flex w-0 justify-center tabular-nums"
          >
            {formatDollars(label)}
          </span>
        ))}
      </div>
      <p id={NOTE_ID} className="mt-2 text-small text-muted">
        Costs are modeled from typical US city prices per repair, not local bids.
      </p>
    </div>
  );
}
