import type { ReactNode } from "react";
import { BarrierIcon, StatusMark } from "@/components/ui/Icon";
import {
  BARRIER_SOURCES,
  BARRIER_TYPES,
  BARRIER_TYPE_LABELS,
  STATE_DISPLAY,
  VERIFICATION_STATES,
} from "@/lib/barriers";
import { SourceBadge } from "./SourceBadge";
import { BUILDING_RAMP, HEIGHT_SCALE, STEPS_COLOR, WALKWAY_COLOR } from "./map-flyover";
import { REACH_COLOR, REACH_M } from "./map-interactions";
import { DESTINATION_TYPES } from "./place-types";
import { BASEMAP } from "./use-map-instance";

// The map draws in WebGL, so this key is the text equivalent of its layers. Every swatch pairs
// colour with a label, and lines differ by shape too (solid, dashed, ring) (WCAG 1.4.1).
const RAMP_GRADIENT = `linear-gradient(90deg, ${BUILDING_RAMP.map(([, color]) => color).join(", ")})`;

/** Enough of the place colours to know them by. */
const PLACE_SAMPLES = DESTINATION_TYPES.slice(0, 3);

/** What the map's lines and buildings mean, and where they come from. */
export function MapKey({
  showsReach,
}: {
  /** Whether selecting a barrier on this map lights up the footpaths around it. */
  readonly showsReach: boolean;
}) {
  return (
    <div className="text-small text-muted">
      <ul
        aria-label="Map key"
        className="af-night flex flex-wrap gap-x-6 gap-y-3 rounded-control p-4"
      >
        <KeyItem label="Footpath">
          <line x1="2" x2="30" y1="8" y2="8" strokeWidth="3" stroke={WALKWAY_COLOR} />
        </KeyItem>
        <KeyItem label="Stairs, not step-free">
          <line
            x1="2"
            x2="30"
            y1="8"
            y2="8"
            strokeWidth="3.5"
            strokeDasharray="4 4"
            stroke={STEPS_COLOR}
          />
        </KeyItem>
        {showsReach ? (
          <KeyItem label={`Footpaths within ${REACH_M} m of the selected barrier`}>
            <circle cx="9" cy="8" r="6.5" strokeWidth="1.5" stroke={REACH_COLOR} />
            <line x1="17" x2="30" y1="8" y2="8" strokeWidth="3.5" stroke={REACH_COLOR} />
          </KeyItem>
        ) : null}
        <li className="flex items-center gap-3">
          <span
            aria-hidden="true"
            className="h-3.5 w-8 rounded-sm"
            style={{ background: RAMP_GRADIENT }}
          />
          <span>Other buildings</span>
        </li>
        <li className="flex items-center gap-3">
          <span aria-hidden="true" className="flex h-4 w-8 items-center justify-center gap-0.5">
            {PLACE_SAMPLES.map(({ id, hover }) => (
              <span key={id} className="size-2.5 rounded-sm" style={{ background: hover }} />
            ))}
          </span>
          <span>Coloured roof edge and sign: a place people travel to</span>
        </li>
      </ul>
      <p className="mt-4">
        Places, paths, and buildings: OpenStreetMap data via {BASEMAP.provider}. They can be missing
        or out of date, and mapped paths are not verified accessible routes. Building heights are
        drawn {HEIGHT_SCALE} times taller than mapped, so the 3D view is easier to read. Building
        details are illustrative: walls, windows, roofs, trees, and street lamps are decoration, and
        landmarks are simplified models.
      </p>
    </div>
  );
}

function KeyItem({ label, children }: { readonly label: string; readonly children: ReactNode }) {
  return (
    <li className="flex items-center gap-3">
      <svg
        aria-hidden="true"
        viewBox="0 0 32 16"
        className="h-4 w-8 shrink-0 fill-none"
        strokeLinecap="round"
      >
        {children}
      </svg>
      <span>{label}</span>
    </li>
  );
}

/** What a barrier's marker says: its picture, and the marks in its corners. */
export function MarkerKey() {
  return (
    <div className="space-y-6 text-small text-muted">
      <section aria-labelledby="key-pictures">
        <h3 id="key-pictures" className="af-h3">
          Picture on each marker
        </h3>
        <ul className="mt-3 space-y-3">
          {BARRIER_TYPES.map((type) => (
            <li key={type} className="flex items-center gap-3 text-ink">
              <span className="af-night af-beacon shrink-0" data-state="unverified">
                <span className="af-beacon-pin [&::after]:hidden [&::before]:hidden">
                  <BarrierIcon type={type} className="af-beacon-symbol" />
                </span>
              </span>
              {BARRIER_TYPE_LABELS[type]}
            </li>
          ))}
        </ul>
      </section>
      <section aria-labelledby="key-status">
        <h3 id="key-status" className="af-h3">
          Mark in its top corner
        </h3>
        <ul className="mt-3 space-y-3">
          {[...VERIFICATION_STATES, "unknown" as const].map((state) => (
            <li key={state} className="flex gap-3">
              <StatusMark state={state} className="size-7" />
              <span>
                <span className="font-bold text-ink">{STATE_DISPLAY[state].label}.</span>{" "}
                {STATE_DISPLAY[state].explanation}
              </span>
            </li>
          ))}
        </ul>
      </section>
      <section aria-labelledby="key-sources">
        <h3 id="key-sources" className="af-h3">
          Where it came from
        </h3>
        <p className="mt-2">Shown in a marker’s lower corner when you point at it or select it.</p>
        <ul className="mt-3 space-y-2">
          {BARRIER_SOURCES.map((source) => (
            <li key={source}>
              <SourceBadge source={source} />
            </li>
          ))}
        </ul>
      </section>
      <section aria-labelledby="key-keyboard">
        <h3 id="key-keyboard" className="af-h3">
          Getting around
        </h3>
        <p className="mt-2">
          A number stands for that many barriers close together. Select it to zoom in and see each
          one.
        </p>
        <p className="mt-2">
          Close up, a barrier stands on the map as a small model of its kind. It is drawn far larger
          than life, and it is not a picture of the place.
        </p>
        <p className="mt-2">
          Tab reaches each marker; Enter selects it. With the map focused, arrow keys pan and + or −
          zoom.
        </p>
      </section>
    </div>
  );
}
