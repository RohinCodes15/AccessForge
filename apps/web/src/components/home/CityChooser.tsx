"use client";

import { useRouter } from "next/navigation";
import { addTransitionType, startTransition, useState, type ReactNode } from "react";
import { searchCities, suggestCities, type CityOption } from "@/lib/city-search";
import { CityBackdrop } from "./CityBackdrop";
import { CityCard } from "./CityCard";
import { CitySearch } from "./CitySearch";
import { FLY_TRANSITION } from "./fly-transition";

/** The tallest of them, so the opening has the most to raise. */
const OPENING_CITY = "seattle";

// The search narrows the featured cards as well as offering suggestions. The cards are plain
// links, so choosing a city also works before or without JavaScript. The city someone is looking
// at, on a card or in the search, is the one that stands behind the headline.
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
  const [previewed, setPreviewed] = useState(OPENING_CITY);
  const found = searchCities(cities, query);
  // A name nobody recognises leaves every card in view, so there is always a way on.
  const featured = cities.filter(({ isFeatured }) => isFeatured);
  const foundCards = featured.filter((item) => found.cities.includes(item));
  const shown = new Set((foundCards.length ? foundCards : featured).map(({ slug }) => slug));
  const [only] = found.cities;
  const city =
    query.trim() && only && found.cities.length === 1
      ? only
      : (cities.find(({ slug }) => slug === previewed) ?? cities[0]);

  function flyTo(slug: string) {
    startTransition(() => {
      addTransitionType(FLY_TRANSITION);
      router.push(`/city/${slug}`);
    });
  }

  return (
    <div className="relative isolate flex min-h-[max(100svh,42rem)] flex-col overflow-hidden">
      <div className="af-page flex flex-1 flex-col pt-24 pb-5 sm:pt-28 lg:pt-32 lg:pb-8">
        {children}
        <div className="relative z-20 mt-5 lg:mt-8">
          <CitySearch
            query={query}
            onQueryChange={setQuery}
            found={found}
            suggestions={suggestCities(cities, query)}
            onChoose={flyTo}
            onEstimate={(name) => router.push(`/city/estimate?city=${encodeURIComponent(name)}`)}
            onPreview={setPreviewed}
          />
        </div>
        {/* The city's own dark stage: under the search on a phone, beside the words from 64rem, where
            the cards stand over its foot. */}
        <div className="af-night af-dusk-horizon relative isolate -mx-5 mt-3 mb-4 flex min-h-32 flex-1 items-end justify-end overflow-hidden p-4 sm:-mx-8 lg:absolute lg:inset-y-0 lg:right-0 lg:left-1/2 lg:z-0 lg:m-0 lg:rounded-bl-[4.5rem] lg:px-8 lg:pb-52">
          {city ? <CityBackdrop city={city} /> : null}
        </div>
        <nav aria-label="Featured cities" className="relative z-10 lg:mt-auto">
          <ul className="grid gap-2.5 sm:grid-cols-3 sm:gap-4 lg:gap-5">
            {featured.map((item) => (
              // Hidden cards keep their place, so the others never move while someone is typing.
              <li
                key={item.slug}
                className={`transition-[opacity,visibility,scale] duration-300 ${
                  shown.has(item.slug) ? "" : "invisible scale-95 opacity-0"
                }`}
              >
                <CityCard
                  city={item}
                  isLit={item.slug === city?.slug}
                  onPreview={() => setPreviewed(item.slug)}
                />
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </div>
  );
}
