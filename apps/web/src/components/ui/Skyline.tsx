import type { CSSProperties } from "react";
import dc from "../../../public/city-models/dc.json";
import fremont from "../../../public/city-models/fremont.json";
import seattle from "../../../public/city-models/seattle.json";
import type { CityModel } from "@/lib/city-model";
import { SKYLINE_HEIGHT, SKYLINE_WIDTH, skylineLayers } from "@/lib/skyline";

// Import this from server components only: the models are 60 to 130 KB, and the page needs just
// the outlines. A layer is a few kilobytes of path.
const MODELS = { dc, fremont, seattle } satisfies Record<string, CityModel>;
export type SkylineCity = keyof typeof MODELS;

const LAYERS = Object.fromEntries(
  Object.entries(MODELS).map(([slug, model]) => [slug, skylineLayers(model)]),
) as Record<SkylineCity, ReturnType<typeof skylineLayers>>;

const LAYER_CLASSES = ["fill-raised/45", "fill-raised/80", "fill-surface"] as const;
/** Roofs lower than this have no room for a lit window. */
const MIN_WINDOW_ROOF = 16;
const WINDOW_DROP = 7;

/** A demo city's real roofs, seen from the south at night. A few windows light up on arrival. */
export function Skyline({
  city,
  className = "",
}: {
  readonly city: SkylineCity;
  readonly className?: string;
}) {
  const layers = LAYERS[city];
  const windows = (layers.at(-1)?.roofs ?? []).filter(([, roof]) => roof > MIN_WINDOW_ROOF);
  return (
    <svg
      aria-hidden="true"
      viewBox={`0 0 ${SKYLINE_WIDTH} ${SKYLINE_HEIGHT}`}
      preserveAspectRatio="none"
      className={`pointer-events-none ${className}`}
    >
      {layers.map((layer, index) => (
        <path key={LAYER_CLASSES[index]} d={layer.path} className={LAYER_CLASSES[index]} />
      ))}
      {windows.map(([x, roof], index) => (
        <rect
          key={x}
          x={x}
          y={SKYLINE_HEIGHT - roof + WINDOW_DROP}
          width={1.4}
          height={3}
          className="af-strike fill-lamp-hot"
          style={{ "--i": 4 + index } as CSSProperties}
        />
      ))}
    </svg>
  );
}
