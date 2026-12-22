"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, type ReactNode, type SubmitEvent } from "react";
import { searchCities, type CityMatches, type CityOption } from "@/lib/city-search";

const INPUT_ID = "city-search";
const STATUS_ID = "city-search-status";

function statusText(query: string, { cities, place }: CityMatches): string {
  const [first] = cities;
  if (!query.trim()) return "Type a city or a place in it, or pick a sign.";
  if (!first) return "No match. AccessForge covers Washington, DC, Seattle and Fremont so far.";
  if (cities.length > 1) return `${cities.length} cities match. Pick a sign.`;
  return place ? `${place} is in ${first.name}.` : `${first.name} matches.`;
}

// One mechanism, not two: the search has no list of its own, it turns the signpost's arms on and
// off. The arms are plain links, so choosing a city also works before or without JavaScript.
export function CityChooser({
  cities,
  children,
}: {
  readonly cities: readonly CityOption[];
  /** Heading and introduction, shown above the search box. */
  readonly children: ReactNode;
}) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const found = searchCities(cities, query);
  const shown = new Set(found.cities.map((city) => city.slug));

  function open(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const [only] = found.cities;
    if (only && found.cities.length === 1) router.push(`/city/${only.slug}`);
    else inputRef.current?.focus();
  }

  return (
    <div className="grid gap-8 lg:grid-cols-[1.1fr_1fr] lg:items-center lg:gap-16">
      <div>
        {children}
        <form role="search" onSubmit={open} className="mt-6 max-w-xl lg:mt-9">
          <label htmlFor={INPUT_ID} className="font-semibold text-ink">
            Find your city
          </label>
          <div className="mt-2 flex gap-2">
            <input
              ref={inputRef}
              id={INPUT_ID}
              type="search"
              autoComplete="off"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              aria-describedby={STATUS_ID}
              className="min-h-14 w-full min-w-0 rounded-lg border-2 border-ink bg-surface px-4 text-lg text-ink"
            />
            <button type="submit" className="af-button-primary min-h-14 shrink-0">
              Open city
            </button>
          </div>
          <p id={STATUS_ID} role="status" className="mt-2 min-h-10 text-sm text-muted">
            {statusText(query, found)}
          </p>
        </form>
      </div>
      <nav aria-label="Featured cities" className="relative lg:py-10">
        {/* The post the arms hang on. */}
        <span
          aria-hidden="true"
          className="absolute -top-2 bottom-0 left-8 w-3 rounded-t-full bg-ink lg:-top-2 lg:left-14 lg:w-4"
        />
        <ul className="relative flex flex-col gap-3 lg:gap-5">
          {cities.map((city) => (
            // Hidden arms keep their place, so the others never move while someone is typing.
            <li key={city.slug} className={shown.has(city.slug) ? "" : "invisible"}>
              <Link
                href={`/city/${city.slug}`}
                className="group block rounded-lg outline-offset-4 transition-transform duration-200 hover:translate-x-2 motion-reduce:transform-none"
              >
                <span className="flex min-h-16 flex-col justify-center bg-accent py-2 pr-12 pl-5 text-surface transition-colors duration-200 [clip-path:polygon(0_0,calc(100%-2rem)_0,100%_50%,calc(100%-2rem)_100%,0_100%)] group-hover:bg-ink lg:min-h-28 lg:pl-8">
                  <span className="text-xl font-bold lg:text-3xl">{city.name}</span>
                  <span className="text-sm lg:mt-1 lg:text-base">{city.detail}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}
