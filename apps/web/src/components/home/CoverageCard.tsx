"use client";

import Link from "next/link";
import { useInView } from "motion/react";
import { useRef } from "react";
import type { City } from "@/lib/cities";
import { FLY_TRANSITION } from "./fly-transition";

const count = (value: number) => value.toLocaleString("en-US");

/** One city's numbers over its own streets: barriers labeled, how much is mapped, what we show. */
export function CoverageCard({
  city: { slug, name, citywide, barrierCount },
  onPoint,
}: {
  readonly city: City;
  /** The pointer or the keyboard arrived at this card, or left it. */
  readonly onPoint: (isPointedAt: boolean) => void;
}) {
  const ref = useRef<HTMLAnchorElement>(null);
  const isInView = useInView(ref, { once: true });
  return (
    <Link
      ref={ref}
      href={`/city/${slug}`}
      transitionTypes={[FLY_TRANSITION]}
      onPointerEnter={() => onPoint(true)}
      onPointerLeave={() => onPoint(false)}
      onFocus={() => onPoint(true)}
      onBlur={() => onPoint(false)}
      className="af-card group isolate flex h-full min-h-48 flex-col overflow-hidden p-5 -outline-offset-4 lg:p-6"
    >
      <span aria-hidden="true" className="absolute inset-0 -z-10">
        <span className="absolute inset-y-0 right-0 w-3/5 overflow-hidden">
          {["", "-dots"].map((layer) => (
            // eslint-disable-next-line @next/next/no-img-element -- small vector files, nothing to optimise
            <img
              key={layer}
              src={`/city-models/${slug}${layer}.svg`}
              alt=""
              loading="lazy"
              className="absolute top-1/2 left-1/2 aspect-square w-[150%] max-w-none -translate-1/2 transition-transform duration-700 ease-out group-hover:scale-110 group-focus-visible:scale-110"
            />
          ))}
        </span>
        <span className="absolute inset-0 bg-linear-to-r from-surface from-60% to-surface/10" />
        {/* A landmark of the city, standing on its streets (scripts/pictures/cities.ts). */}
        {/* eslint-disable-next-line @next/next/no-img-element -- already a small WebP */}
        <img
          src={`/pictures/city-${slug}.webp`}
          alt=""
          width={420}
          height={420}
          loading="lazy"
          className="absolute top-[3%] right-[2%] h-[66%] w-auto max-w-none max-[360px]:h-[42%] transition-transform duration-700 ease-out group-hover:-translate-y-1.5 group-focus-visible:-translate-y-1.5"
        />
      </span>
      <span className="af-h3">{name}</span>
      {citywide ? (
        <>
          <span className="mt-4 block text-small text-muted">
            <span className="af-display block text-h2 text-blocked">
              {count(citywide.barriers)}
            </span>{" "}
            barrier labels citywide
          </span>
          <span className="mt-auto block pt-5 text-small">
            <strong className="text-ink">{citywide.mappedPercent}%</strong>{" "}
            <span className="text-muted">of streets mapped</span>
          </span>
          <span aria-hidden="true" className="mt-2 block h-1.5 w-full rounded-full bg-raised">
            {isInView ? (
              <span
                className="af-fill block h-full origin-left rounded-full bg-lamp"
                style={{ width: `${citywide.mappedPercent}%` }}
              />
            ) : null}
          </span>
        </>
      ) : (
        <span className="mt-4 mb-auto block max-w-[20ch] text-small text-muted">
          No citywide count yet. Its barriers are read from OpenStreetMap.
        </span>
      )}
      <span className="mt-3 block text-small text-muted">
        {count(barrierCount)} on the AccessForge map
      </span>
    </Link>
  );
}
