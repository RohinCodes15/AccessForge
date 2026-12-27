"use client";

import { useRef, useState, type CSSProperties, type KeyboardEvent, type SubmitEvent } from "react";
import { PageIcon } from "@/components/ui/Icon";
import type { CityMatches, Suggestion } from "@/lib/city-search";

const INPUT_ID = "city-search";
const STATUS_ID = "city-search-status";
const LIST_ID = "city-search-suggestions";
const ESTIMATE_ID = "estimate";
const optionId = (suggestion: Suggestion) => `${LIST_ID}-${suggestion.id}`;

function statusText(query: string, { cities, place }: CityMatches): string {
  const [first] = cities;
  if (!query.trim()) return "Type a city, or a place in it such as a library.";
  if (!first) return "Not on the site yet. Press Enter to estimate it from OpenStreetMap.";
  if (cities.length > 1) return "Choose a city from the list or the cards.";
  return place ? `${place} is in ${first.name}.` : `Press Enter to open ${first.name}.`;
}

/**
 * Search box with suggestions. It stays a plain search box to assistive tech, with the list wired
 * up through aria-controls and aria-activedescendant, so focus never leaves the text.
 */
export function CitySearch({
  query,
  onQueryChange,
  found,
  suggestions,
  onChoose,
  onEstimate,
  onPreview,
}: {
  readonly query: string;
  readonly onQueryChange: (query: string) => void;
  readonly found: CityMatches;
  readonly suggestions: readonly Suggestion[];
  readonly onChoose: (slug: string) => void;
  /** Looks up a US city the site does not have. */
  readonly onEstimate: (city: string) => void;
  /** The suggestion now under the pointer or the arrow keys. */
  readonly onPreview: (slug: string) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  // A name that only matched a place may still be a city of its own.
  const canEstimate = query.trim() !== "" && (!found.cities.length || found.place !== undefined);
  const estimateLabel = `Estimate “${query.trim()}” as a US city`;
  // The list covers what is under the box, so while it is open the estimate is one of its choices.
  const options =
    canEstimate && suggestions.length
      ? [...suggestions, { id: ESTIMATE_ID, slug: "", label: estimateLabel }]
      : suggestions;
  const isListShown = isOpen && options.length > 0;
  const active = isListShown ? options[activeIndex] : undefined;

  function choose({ id, slug }: Suggestion) {
    if (id === ESTIMATE_ID) onEstimate(query.trim());
    else onChoose(slug);
  }

  function lookAt(index: number) {
    setActiveIndex(index);
    const suggestion = options[index];
    if (suggestion?.slug) onPreview(suggestion.slug);
  }

  function change(next: string) {
    onQueryChange(next);
    setActiveIndex(-1);
    setIsOpen(true);
  }

  function move(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Escape" && isListShown) {
      event.preventDefault();
      setIsOpen(false);
      setActiveIndex(-1);
      return;
    }
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (!step || !options.length) return;
    event.preventDefault();
    setIsOpen(true);
    // One stop past the ends is the text itself, so arrows can always get back to typing.
    const stops = options.length + 1;
    lookAt(((activeIndex + 1 + step + stops) % stops) - 1);
  }

  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const [only] = found.cities;
    if (active) choose(active);
    else if (query.trim() && only && found.cities.length === 1) onChoose(only.slug);
    else if (query.trim() && !only) onEstimate(query.trim());
    else inputRef.current?.focus();
  }

  return (
    <form role="search" onSubmit={submit} className="relative z-20 max-w-xl">
      <label htmlFor={INPUT_ID} className="text-lead font-semibold text-ink">
        Find your city
      </label>
      <div className="mt-2 flex items-center gap-2 rounded-full border border-control bg-canvas/85 p-1.5 pl-4 shadow-card backdrop-blur-md has-[input:focus-visible]:border-accent has-[input:focus-visible]:outline-3 has-[input:focus-visible]:outline-accent sm:pl-5">
        <svg aria-hidden="true" viewBox="0 0 24 24" className="af-icon size-6 shrink-0 text-muted">
          <circle cx={11} cy={11} r={6.5} />
          <path d="M16 16l4.5 4.5" />
        </svg>
        <input
          ref={inputRef}
          id={INPUT_ID}
          type="search"
          autoComplete="off"
          value={query}
          onChange={(event) => change(event.target.value)}
          onKeyDown={move}
          onFocus={() => setIsOpen(true)}
          onBlur={() => setIsOpen(false)}
          aria-describedby={STATUS_ID}
          aria-autocomplete="list"
          aria-controls={isListShown ? LIST_ID : undefined}
          aria-activedescendant={active ? optionId(active) : undefined}
          className="min-h-12 w-full min-w-0 appearance-none bg-transparent text-lg text-ink outline-none"
        />
        <button type="submit" className="af-button-primary shrink-0">
          Open city
        </button>
      </div>
      <p
        id={STATUS_ID}
        role="status"
        className="mt-2.5 min-h-6 pl-1 text-small leading-snug text-muted"
      >
        {statusText(query, found)}
      </p>
      {canEstimate && !isListShown ? (
        <button
          type="button"
          className="af-button-secondary mt-1 min-h-11 max-w-full px-4 text-small"
          onClick={() => onEstimate(query.trim())}
        >
          {estimateLabel}
        </button>
      ) : null}
      {isListShown ? (
        <ul
          id={LIST_ID}
          role="listbox"
          aria-label="Matching cities and places"
          className="af-glass absolute inset-x-0 top-[6.25rem] flex flex-col gap-1 overflow-hidden bg-surface p-2"
        >
          {options.map((suggestion, index) => (
            <li
              key={suggestion.id}
              id={optionId(suggestion)}
              role="option"
              aria-selected={index === activeIndex}
              data-selected={index === activeIndex ? "" : undefined}
              style={{ "--i": index } as CSSProperties}
              // Keeps focus in the search box, so its blur does not close the list first.
              onPointerDown={(event) => event.preventDefault()}
              onPointerMove={() => {
                if (index !== activeIndex) lookAt(index);
              }}
              onClick={() => choose(suggestion)}
              className="af-row af-unfold flex min-h-12 cursor-pointer items-center gap-3 px-3.5 py-2 text-ink"
            >
              <PageIcon href={suggestion.city ? "/barriers" : "/city/fremont"} />
              <span className="flex min-w-0 flex-wrap items-baseline gap-x-2.5">
                <span className="font-semibold">{suggestion.label}</span>
                {suggestion.city ? (
                  <span className="text-small text-muted">in {suggestion.city}</span>
                ) : null}
              </span>
            </li>
          ))}
        </ul>
      ) : null}
    </form>
  );
}
