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
    <div className="af-dusk-horizon relative isolate flex min-h-[max(100svh,42rem)] flex-col overflow-hidden">
      {/* The words keep a dark sky of their own where the city stands behind them. Above the city it
          is as long as the words, whatever the height of the screen. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10 bg-linear-to-b from-abyss from-[22rem] to-transparent to-[29rem] sm:from-[24rem] sm:to-[31rem] lg:bg-linear-to-r lg:from-22% lg:to-62%"
      />
      {/* Beside the city the sky is darker behind the headline, where towers and pins pass by. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10 hidden bg-radial-[62%_13rem_at_30%_14rem] from-abyss/80 from-50% to-transparent lg:block"
      />
      {/* The city runs into the dark street of the story below it. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 -z-10 h-40 bg-linear-to-t from-canvas to-transparent"
      />
      <div className="af-page flex flex-1 flex-col pt-24 pb-5 sm:pt-28 lg:pt-32 lg:pb-8">
        {children}
        <div className="mt-5 lg:mt-8">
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
        <div className="mt-auto flex min-h-16 items-end justify-end pt-4 pb-3 lg:pb-4">
          {city ? <CityBackdrop city={city} /> : null}
        </div>
        <nav aria-label="Featured cities">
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
