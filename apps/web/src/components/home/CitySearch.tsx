"use client";

import { useRef, useState, type CSSProperties, type KeyboardEvent, type SubmitEvent } from "react";
import type { CityMatches, Suggestion } from "@/lib/city-search";

const INPUT_ID = "city-search";
const STATUS_ID = "city-search-status";
const LIST_ID = "city-search-suggestions";
const optionId = (suggestion: Suggestion) => `${LIST_ID}-${suggestion.id}`;

function statusText(query: string, { cities, place }: CityMatches): string {
  const [first] = cities;
  if (!query.trim()) return "Type a city, or a place in it such as a library.";
  if (!first) return "No city or place matches that name. Check the spelling or choose a card.";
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
}: {
  readonly query: string;
  readonly onQueryChange: (query: string) => void;
  readonly found: CityMatches;
  readonly suggestions: readonly Suggestion[];
  readonly onChoose: (slug: string) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const isListShown = isOpen && suggestions.length > 0;
  const active = isListShown ? suggestions[activeIndex] : undefined;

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
    if (!step || !suggestions.length) return;
    event.preventDefault();
    setIsOpen(true);
    // One stop past the ends is the text itself, so arrows can always get back to typing.
    const stops = suggestions.length + 1;
    setActiveIndex((index) => ((index + 1 + step + stops) % stops) - 1);
  }

  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const [only] = found.cities;
    if (active) onChoose(active.slug);
    else if (query.trim() && only && found.cities.length === 1) onChoose(only.slug);
    else inputRef.current?.focus();
  }

  return (
    <form role="search" onSubmit={submit} className="relative z-20 max-w-xl">
      <label
        htmlFor={INPUT_ID}
        className="inline-block rounded-sm bg-marker pr-2 text-lg font-bold text-ink"
      >
        Find your city
      </label>
      <div className="mt-1.5 flex gap-2">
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
          className="min-h-14 w-full min-w-0 rounded-lg border-2 border-ink bg-surface px-4 text-lg text-ink shadow-[0_4px_0_0_var(--color-ink)]"
        />
        <button
          type="submit"
          className="af-button min-h-14 shrink-0 bg-ink text-surface shadow-[0_4px_0_0_#000] hover:bg-accent-hover active:shadow-none"
        >
          Open city
        </button>
      </div>
      <p id={STATUS_ID} role="status" className="mt-2.5 min-h-6 text-sm leading-snug text-ink">
        {/* Its own yellow, so small text never sits on the buildings. */}
        <span className="rounded-sm bg-marker box-decoration-clone py-1 pr-2">
          {statusText(query, found)}
        </span>
      </p>
      {isListShown ? (
        <ul
          id={LIST_ID}
          role="listbox"
          aria-label="Matching cities and places"
          className="absolute inset-x-0 top-24 overflow-hidden rounded-lg border-2 border-ink bg-surface shadow-lift"
        >
          {suggestions.map((suggestion, index) => (
            <li
              key={suggestion.id}
              id={optionId(suggestion)}
              role="option"
              aria-selected={index === activeIndex}
              style={{ "--i": index } as CSSProperties}
              // Keeps focus in the search box, so its blur does not close the list first.
              onPointerDown={(event) => event.preventDefault()}
              onPointerMove={() => setActiveIndex(index)}
              onClick={() => onChoose(suggestion.slug)}
              className="af-unfold relative flex min-h-12 cursor-pointer flex-wrap items-baseline gap-x-3 px-4 py-2.5 text-ink before:absolute before:inset-y-0 before:left-0 before:w-1.5 before:origin-top before:scale-y-0 before:bg-ink before:transition-transform before:duration-150 active:scale-[0.98] aria-selected:bg-marker aria-selected:before:scale-y-100"
            >
              <span className="font-semibold">{suggestion.label}</span>
              {suggestion.city ? (
                <span className="text-sm text-ink/80">in {suggestion.city}</span>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
    </form>
  );
}
