"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useInView } from "motion/react";
import { useRef, useState, ViewTransition } from "react";
import { Odometer } from "@/components/ui/Odometer";
import type { CityOption } from "@/lib/city-search";
import { useMediaQuery } from "@/lib/use-media-query";
import { whenStill } from "@/lib/webgl";
import { cityTitleTransition, FLY_TRANSITION } from "./fly-transition";

// The map library is only fetched the first time someone points at a card.
const MiniMap = dynamic(() => import("./MiniMap").then((module) => module.MiniMap), { ssr: false });
/** A barrier's dot, as a share of the street picture's half width before it is enlarged. */
const DOT_SHARE = 0.026;
/** Below this width a card has no room for a live map and the map's credit beside its words. */
const SMALL_CARD_QUERY = "(width < 80rem)";
/** Clears the streets behind the words, like the halo of a label on a map. */
const CLEAR_GROUND =
  "relative w-fit before:absolute before:inset-0 before:-z-10 before:bg-surface before:shadow-[0_0_0.5rem_0.5rem_var(--color-surface)]";

/**
 * A featured city: its streets at night with every mapped barrier lit. It leans toward the pointer
 * and shows the city's live map while pointed at.
 */
export function CityCard({
  city,
  isLit = false,
  onPreview,
}: {
  readonly city: CityOption;
  /** This is the city standing behind the headline. */
  readonly isLit?: boolean;
  /** Someone is looking at this card with a mouse or the keyboard. */
  readonly onPreview?: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const isInView = useInView(ref, { once: true });
  const isSmall = useMediaQuery(SMALL_CARD_QUERY);
  const [hasOpenedMap, setHasOpenedMap] = useState(false);
  const [isPointedAt, setIsPointedAt] = useState(false);
  const cancelShow = useRef(() => {});
  const show = () => {
    setHasOpenedMap(true);
    setIsPointedAt(true);
    onPreview?.();
  };
  return (
    <div ref={ref} data-lit={isLit ? "" : undefined} className="af-card af-tilt @container h-full">
      <div
        aria-hidden="true"
        inert
        className="absolute inset-0 isolate overflow-hidden rounded-[inherit]"
      >
        <StreetPicture city={city} />
        {hasOpenedMap && !isSmall ? (
          <div
            className={`absolute inset-0 transition-opacity duration-500 ${isPointedAt ? "opacity-100" : "opacity-0"}`}
          >
            <MiniMap city={city} />
          </div>
        ) : null}
        <div className="absolute inset-0 bg-linear-to-r from-surface from-50% to-surface/0 to-85%" />
      </div>
      <Link
        href={`/city/${city.slug}`}
        transitionTypes={[FLY_TRANSITION]}
        // A touch opens the city at once, so only a mouse or the keyboard asks for the map.
        onPointerEnter={(event) => {
          // The card may only be passing under a resting mouse as the page scrolls.
          if (event.pointerType === "mouse") cancelShow.current = whenStill(show);
        }}
        onPointerLeave={() => {
          cancelShow.current();
          setIsPointedAt(false);
        }}
        onFocus={show}
        onBlur={() => setIsPointedAt(false)}
        className="relative isolate flex h-full min-h-20 flex-col justify-center rounded-[inherit] px-5 py-3.5 -outline-offset-4 sm:min-h-32 sm:justify-end lg:min-h-36 lg:px-6 lg:py-5"
      >
        <ViewTransition name={cityTitleTransition(city.slug)} share="af-morph" default="none">
          {/* Sized by the card, so no name breaks where three stand side by side. */}
          <span
            className={`af-display block text-[min(1.375rem,8.8cqi)] leading-none lg:text-[1.75rem] ${CLEAR_GROUND}`}
          >
            {city.name}
          </span>
        </ViewTransition>
        <span className={`mt-1.5 block text-small leading-snug text-muted ${CLEAR_GROUND}`}>
          {city.barrierCount === undefined ? null : (
            <>
              <Odometer
                text={String(city.barrierCount)}
                isRollingIn={isInView}
                className="translate-y-[0.1em] font-display text-lg font-bold text-blocked"
              />{" "}
            </>
          )}
          {city.detail}
        </span>
      </Link>
    </div>
  );
}

/** Where the city's barriers (or, without any, its places) sit on its real streets. */
function StreetPicture({
  city: { slug, plan, barrierCount },
}: {
  readonly city: Pick<CityOption, "slug" | "plan" | "barrierCount">;
}) {
  if (!plan) return null;
  const { radius, zoom, dots } = plan;
  return (
    // The picture stands in the right half, clear of the name.
    <div className="absolute inset-y-0 right-0 w-1/2">
      <div
        className="absolute top-1/2 left-1/2 aspect-square -translate-1/2"
        style={{ width: `${Math.round(zoom * 100)}%` }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- a small vector file, nothing to optimise */}
        <img src={`/city-models/${slug}.svg`} alt="" className="absolute inset-0 size-full" />
        <svg
          viewBox={`${-radius} ${-radius} ${radius * 2} ${radius * 2}`}
          className={`absolute inset-0 size-full ${barrierCount ? "text-blocked" : "text-place-transit"}`}
        >
          {dots.map(([x, y]) => (
            <g key={`${x},${y}`} fill="currentColor">
              <circle cx={x} cy={y} r={(radius * DOT_SHARE * 2.4) / zoom} fillOpacity={0.22} />
              <circle data-dot="" cx={x} cy={y} r={(radius * DOT_SHARE) / zoom} />
            </g>
          ))}
        </svg>
      </div>
    </div>
  );
}
