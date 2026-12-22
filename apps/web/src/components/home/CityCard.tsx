"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useInView } from "motion/react";
import { useRef, useState, ViewTransition } from "react";
import { SpotlightCard } from "@/components/motion/SpotlightCard";
import { Odometer } from "@/components/ui/Odometer";
import type { CityOption } from "@/lib/city-search";
import { cityTitleTransition, FLY_TRANSITION } from "./fly-transition";

// The map library is only fetched the first time someone points at a card.
const MiniMap = dynamic(() => import("./MiniMap").then((module) => module.MiniMap), { ssr: false });

/** A featured city: leans toward the pointer and shows the city's real map while pointed at. */
export function CityCard({ city }: { readonly city: CityOption }) {
  const ref = useRef<HTMLDivElement>(null);
  const isInView = useInView(ref, { once: true });
  const [hasOpenedMap, setHasOpenedMap] = useState(false);
  const [isPointedAt, setIsPointedAt] = useState(false);
  const show = () => {
    setHasOpenedMap(true);
    setIsPointedAt(true);
  };
  return (
    <div ref={ref} className="h-full">
      <SpotlightCard className="h-full rounded-xl border-2 border-ink bg-surface shadow-[0_4px_0_0_var(--color-ink)]">
        <div className="flex h-full flex-row-reverse sm:flex-col">
          <div
            aria-hidden="true"
            inert
            className="relative w-28 shrink-0 overflow-hidden border-l-2 border-ink bg-canvas sm:h-24 sm:w-full sm:border-b-2 sm:border-l-0 lg:h-28"
          >
            <PointPlot city={city} />
            {hasOpenedMap ? (
              <div
                className={`absolute inset-0 transition-opacity duration-300 ${isPointedAt ? "opacity-100" : "opacity-0"}`}
              >
                <MiniMap city={city} />
              </div>
            ) : null}
          </div>
          <Link
            href={`/city/${city.slug}`}
            transitionTypes={[FLY_TRANSITION]}
            // A touch opens the city at once, so only a mouse or the keyboard asks for the map.
            onPointerEnter={(event) => {
              if (event.pointerType === "mouse") show();
            }}
            onPointerLeave={() => setIsPointedAt(false)}
            onFocus={show}
            onBlur={() => setIsPointedAt(false)}
            className="flex min-w-0 flex-1 flex-col justify-center px-4 py-3 -outline-offset-4 after:absolute after:inset-0 lg:px-5 lg:py-4"
          >
            <ViewTransition name={cityTitleTransition(city.slug)} share="af-morph" default="none">
              <span className="af-display block w-fit text-2xl leading-none lg:text-3xl">
                {city.name}
              </span>
            </ViewTransition>
            <span className="mt-1.5 block text-sm leading-snug text-muted">
              {city.barrierCount === undefined ? null : (
                <>
                  <Odometer
                    text={String(city.barrierCount)}
                    isRollingIn={isInView}
                    className="translate-y-[0.1em] font-display text-lg font-bold text-ink"
                  />{" "}
                </>
              )}
              {city.detail}
            </span>
          </Link>
        </div>
      </SpotlightCard>
    </div>
  );
}

/** Where the city's barriers (or, without any, its places) sit relative to each other. */
function PointPlot({ city: { points, barrierCount } }: { readonly city: CityOption }) {
  const place = placer(points);
  return (
    // Percentages, so the plot fills the window at any shape without cutting a dot.
    <svg className="absolute inset-0 size-full">
      {points.map((point) => {
        const [x, y] = place(point);
        return (
          <circle
            key={point.join()}
            cx={`${x}%`}
            cy={`${y}%`}
            r={4}
            className={barrierCount ? "fill-blocked" : "fill-ink"}
          />
        );
      })}
    </svg>
  );
}

const PLOT_MARGIN = 14;
type Point = CityOption["points"][number];

/** Turns coordinates into percentages across and down the plot. */
function placer(points: readonly Point[]): (point: Point) => readonly [string, string] {
  const scale = (values: readonly number[]) => {
    const low = Math.min(...values);
    const spread = Math.max(...values) - low || 1;
    return (value: number) => PLOT_MARGIN + ((value - low) / spread) * (100 - PLOT_MARGIN * 2);
  };
  const across = scale(points.map(([lng]) => lng));
  const up = scale(points.map(([, lat]) => lat));
  return ([lng, lat]) => [across(lng).toFixed(1), (100 - up(lat)).toFixed(1)];
}
