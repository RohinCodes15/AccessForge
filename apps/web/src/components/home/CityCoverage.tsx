"use client";

import { useInView } from "motion/react";
import { useRef, useState } from "react";
import { Odometer } from "@/components/ui/Odometer";
import type { City } from "@/lib/cities";
import { CoverageCard } from "./CoverageCard";
import { CoverageMap } from "./CoverageMap";

const DAY = new Intl.DateTimeFormat("en-US", { dateStyle: "long", timeZone: "UTC" });

/**
 * How far the data reaches: every label volunteers have made in these cities, where the cities
 * are, and a card for each. Pointing at a card lights its city on the map. The cards carry
 * everything the map shows.
 */
export function CityCoverage({ cities }: { readonly cities: readonly City[] }) {
  const ref = useRef<HTMLParagraphElement>(null);
  const isInView = useInView(ref, { once: true });
  const [active, setActive] = useState<string | null>(null);
  const counted = cities.flatMap(({ citywide }) => citywide ?? []);
  const labels = counted.reduce((sum, city) => sum + city.labels, 0);
  // The oldest count: the total is at least as recent as this.
  const [since] = counted.map(({ retrieved }) => retrieved).toSorted();
  return (
    <section aria-labelledby="coverage-heading" className="bg-canvas py-20 lg:py-28">
      <div className="af-page">
        <div className="grid items-center gap-x-12 gap-y-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
          <div>
            <h2 id="coverage-heading" className="af-display max-w-[14ch] text-title">
              How much of each city is mapped
            </h2>
            {since ? (
              <>
                <p ref={ref} className="mt-8 lg:mt-12">
                  <Odometer
                    text={labels.toLocaleString("en-US")}
                    isRollingIn={isInView}
                    className="af-display text-[clamp(2.5rem,1.2rem+5vw,4.5rem)] leading-none text-primary"
                  />
                  <span className="mt-3 block text-lead">
                    sidewalk labels made by Project Sidewalk volunteers in these cities
                  </span>
                </p>
                <p className="mt-3 max-w-[46ch] text-small text-muted">
                  Counted {DAY.format(new Date(since))}. A label can mark a barrier, and also a good
                  curb ramp or a crosswalk. AccessForge has not checked them.
                </p>
              </>
            ) : null}
          </div>
          <div className="af-night rounded-panel p-5 sm:p-8">
            <CoverageMap cities={cities} active={active} />
          </div>
        </div>
        <ul className="mt-10 grid gap-3 sm:grid-cols-2 sm:gap-4 lg:mt-14 lg:grid-cols-3 lg:gap-5">
          {cities.map((city) => (
            <li key={city.slug}>
              <CoverageCard
                city={city}
                onPoint={(isPointedAt) => setActive(isPointedAt ? city.slug : null)}
              />
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
