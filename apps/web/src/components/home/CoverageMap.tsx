"use client";

import { useInView } from "motion/react";
import { useRef, type CSSProperties } from "react";
import type { City } from "@/lib/cities";
import { placeLabels, type PlacedLabel } from "@/lib/map-labels";
import { US_MAP, usPoint } from "@/lib/us-projection";

const DOT = 7;
/** Type sizes in map units: the map is half as wide on a phone, so its names are twice as large. */
const LABEL_SETS = [
  { type: 40, className: "sm:hidden" },
  { type: 22, className: "max-sm:hidden" },
] as const;
const IN_PLACE = { transformBox: "fill-box", transformOrigin: "center" } as const;

/** Where the cities are. A picture beside the cards, which say the same in words. */
export function CoverageMap({
  cities,
  active,
}: {
  readonly cities: readonly City[];
  /** The city someone is pointing at on its card. */
  readonly active: string | null;
}) {
  const ref = useRef<HTMLDivElement>(null);
  // The cities light up one after another once the map itself is on the screen.
  const isShown = useInView(ref, { once: true, amount: 0.4 });
  // West to east, the order they light up in.
  const points = cities
    .map(({ slug, name, center }) => ({
      id: slug,
      label: name.split(",")[0]!,
      at: usPoint(center),
    }))
    .toSorted((a, b) => a.at[0] - b.at[0]);
  return (
    <div
      ref={ref}
      role="img"
      aria-label={`Map of the United States marking ${cities.map(({ name }) => name).join("; ")}.`}
      className="relative"
      style={{ aspectRatio: `${US_MAP.width} / ${US_MAP.height}` }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- a small vector file, nothing to optimise */}
      <img src="/us-map.svg" alt="" className="absolute inset-0 size-full" />
      <svg
        aria-hidden="true"
        viewBox={`0 0 ${US_MAP.width} ${US_MAP.height}`}
        className={`absolute inset-0 size-full overflow-visible ${isShown ? "" : "invisible"}`}
      >
        {points.map(({ id, at: [x, y] }, index) => (
          <g key={id} transform={`translate(${x.toFixed(1)} ${y.toFixed(1)})`}>
            <circle
              r={DOT * 3}
              className={`fill-lamp transition-[scale,opacity] duration-300 ${id === active ? "scale-150 opacity-45" : "opacity-20"}`}
              style={IN_PLACE}
            />
            {isShown ? (
              <circle
                r={DOT}
                className="af-spring-in fill-lamp-hot"
                style={{ ...IN_PLACE, "--i": index * 2 } as CSSProperties}
              />
            ) : null}
          </g>
        ))}
        {LABEL_SETS.map(({ type, className }) => (
          <g key={type} className={className} fontSize={type}>
            {placeLabels(points, { type, dot: DOT, width: US_MAP.width }).map((label) => (
              <CityName key={label.id} label={label} isActive={label.id === active} />
            ))}
          </g>
        ))}
      </svg>
    </div>
  );
}

function CityName({
  label: { text, x, y, anchor },
  isActive,
}: {
  readonly label: PlacedLabel;
  readonly isActive: boolean;
}) {
  return (
    <text
      x={x}
      y={y}
      textAnchor={anchor}
      strokeWidth={5}
      strokeLinejoin="round"
      className={`stroke-canvas font-semibold transition-[fill] duration-300 [paint-order:stroke] ${isActive ? "fill-lamp-hot" : "fill-ink"}`}
    >
      {text}
    </text>
  );
}
