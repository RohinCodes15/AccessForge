"use client";

import { useRouter } from "next/navigation";
import { addTransitionType, startTransition, useState, type ReactNode } from "react";
import { searchCities, suggestCities, type CityOption } from "@/lib/city-search";
import { CityBackdrop } from "./CityBackdrop";
import { CityCard } from "./CityCard";
import { CitySearch } from "./CitySearch";
import { FLY_TRANSITION } from "./fly-transition";

// The search narrows the featured cards as well as offering suggestions. The cards are plain
// links, so choosing a city also works before or without JavaScript.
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
  const found = searchCities(cities, query);
  // A name nobody recognises leaves every card in view, so there is always a way on.
  const shown = new Set((found.cities.length ? found.cities : cities).map(({ slug }) => slug));

  function flyTo(slug: string) {
    startTransition(() => {
      addTransitionType(FLY_TRANSITION);
      router.push(`/city/${slug}`);
    });
  }

  return (
    <div className="relative isolate overflow-hidden bg-marker">
      <CityBackdrop />
      {/* Where the city sits behind the headline, the words keep a clear field of their own. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-72 bg-linear-to-b from-marker from-65% to-marker/0 sm:h-80 lg:h-96 xl:inset-y-0 xl:right-auto xl:h-auto xl:w-[72%] xl:bg-linear-to-r xl:from-78%"
      />
      <div className="relative mx-auto flex max-w-7xl flex-col px-4 pt-7 pb-6 sm:px-6 sm:pt-10 lg:min-h-[min(52rem,100dvh)] lg:px-10 lg:pt-14 lg:pb-10">
        {children}
        <div className="mt-5 lg:mt-8">
          <CitySearch
            query={query}
            onQueryChange={setQuery}
            found={found}
            suggestions={suggestCities(cities, query)}
            onChoose={flyTo}
          />
        </div>
        <nav aria-label="Featured cities" className="mt-4 lg:mt-auto lg:pt-10">
          <ul className="grid gap-3 sm:grid-cols-3 lg:gap-5">
            {cities.map((city) => (
              // Hidden cards keep their place, so the others never move while someone is typing.
              <li
                key={city.slug}
                className={`transition-[opacity,visibility,transform] duration-300 ${
                  shown.has(city.slug) ? "" : "invisible scale-95 opacity-0"
                }`}
              >
                <CityCard city={city} />
              </li>
            ))}
          </ul>
        </nav>
      </div>
      {/* The strip of warning bumps at the edge of a curb ramp. */}
      <div aria-hidden="true" className="af-tactile relative h-11 border-t-2 border-ink/15" />
    </div>
  );
}
