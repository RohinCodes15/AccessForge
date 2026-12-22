import type { CSSProperties } from "react";
import { CITY_MODELS, type ModeledCity } from "@/lib/city-models";
import { SKYLINE_HEIGHT, SKYLINE_WIDTH, skylineLayers, WINDOW } from "@/lib/skyline";

// Import this from server components only: the models are 60 to 130 KB, and the page needs just
// the outlines. A layer is a few kilobytes of path.
export type SkylineCity = ModeledCity;

const LAYERS = Object.fromEntries(
  Object.entries(CITY_MODELS).map(([slug, model]) => [slug, skylineLayers(model)]),
) as Record<SkylineCity, ReturnType<typeof skylineLayers>>;

/** The far row first. Haze hides its windows. */
const ROWS = [
  { front: "fill-raised/45", window: null },
  { front: "fill-raised/80", window: "stroke-lamp-hot/45" },
  { front: "fill-surface", window: "stroke-lamp-hot" },
] as const;

/** A demo city's real roofs, seen from the south at night. Its windows come on from west to east. */
export function Skyline({
  city,
  className = "",
}: {
  readonly city: SkylineCity;
  readonly className?: string;
}) {
  return (
    <svg
      aria-hidden="true"
      viewBox={`0 0 ${SKYLINE_WIDTH} ${SKYLINE_HEIGHT}`}
      preserveAspectRatio="none"
      className={`pointer-events-none ${className}`}
    >
      {LAYERS[city].map(({ path, windows }, row) => (
        <g key={row}>
          <path d={path} className={ROWS[row]!.front} />
          {windows.map((group, index) =>
            group && ROWS[row]!.window ? (
              <path
                key={index}
                d={group}
                strokeWidth={WINDOW.height}
                className={`af-strike ${ROWS[row]!.window}`}
                style={{ "--i": 4 + index } as CSSProperties}
              />
            ) : null,
          )}
        </g>
      ))}
    </svg>
  );
}
