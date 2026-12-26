"use client";

import { m } from "motion/react";
import { usePrefersReducedMotion } from "@/components/motion/use-prefers-reduced-motion";
import { ConfettiBurst } from "@/components/ui/ConfettiBurst";
import { Icon } from "@/components/ui/Icon";
import { Odometer } from "@/components/ui/Odometer";
import { placeCategory, placeName } from "@/lib/place-categories";
import { placesReconnected } from "@/lib/places-reconnected";
import { formatNumber, recommended, type Network, type Plan } from "@/lib/planning-api";

const JUMP = { type: "spring", stiffness: 420, damping: 13 } as const;
const NAMES_SHOWN = 4;

/** What a plan is judged by: the listed places newly in reach, and its gain in percent. */
export function planImpact(plan: Plan) {
  const best = recommended(plan);
  const reached = new Set(placesReconnected(plan.network, best.selected_repair_ids));
  return {
    places: plan.network.destinations.filter(({ id }) => reached.has(id)),
    gain: plan.accessibility_before > 0 ? (best.delta_a / plan.accessibility_before) * 100 : 0,
  };
}

/** `figure` and the words after it: places, or the gain when it comes without a sure place. */
export function impactWords({ places, gain }: ReturnType<typeof planImpact>) {
  if (!places.length && gain > 0) return { figure: `+${formatNumber(gain)}%`, unit: "access" };
  return { figure: String(places.length), unit: places.length === 1 ? "place" : "places" };
}

/** The number a plan is judged by. It springs up, with one burst, each time a plan finishes. */
export function PlacesReconnected({
  plan,
  planKey,
}: {
  readonly plan: Plan;
  /** Changes with every finished plan, so each one gets its moment. */
  readonly planKey: string;
}) {
  const isInstant = usePrefersReducedMotion();
  const impact = planImpact(plan);
  const { places, gain } = impact;
  const { figure, unit } = impactWords(impact);
  const count = places.length;
  const isGain = count > 0 || gain > 0;
  return (
    <div className="relative">
      <p className="relative flex flex-wrap items-end gap-x-3.5">
        {/* The light the number gives off, once there is something to celebrate. */}
        <span
          aria-hidden="true"
          className={`absolute -inset-x-6 -inset-y-10 bg-[radial-gradient(closest-side,color-mix(in_srgb,var(--color-lamp)_26%,transparent),transparent)] transition-opacity duration-500 ${isGain ? "" : "opacity-0"}`}
        />
        <m.span
          key={planKey}
          initial={isInstant ? false : { scale: 0.3, y: 18 }}
          animate={{ scale: 1, y: 0 }}
          transition={JUMP}
          className={`relative inline-block origin-bottom-left af-figure ${count ? "text-[5.25rem]" : "text-[4rem]"} ${isGain ? "text-primary" : "text-muted"}`}
        >
          <Odometer text={figure} />
        </m.span>{" "}
        <span className="relative af-h3 pb-1.5">
          {count || !isGain ? (
            <>
              {unit} <br />
              reconnected
            </>
          ) : (
            <>
              modeled <br />
              access
            </>
          )}
        </span>
      </p>
      <p className="relative mt-2 text-small text-muted">
        {count || !isGain
          ? "Modeled: listed places that at least one home can newly reach by wheelchair."
          : "Modeled: nobody has checked these barriers, so the gain counts them as there or not by chance. If all of them are there, these repairs alone bring no listed place back in reach."}
      </p>
      {count ? (
        <>
          <ul className="relative mt-3 flex flex-wrap gap-1.5">
            {places.slice(0, NAMES_SHOWN).map((place) => (
              <PlaceChip key={place.id} place={place} />
            ))}
          </ul>
          {count > NAMES_SHOWN ? (
            <details className="relative mt-1">
              <summary className="af-link inline-flex min-h-11 cursor-pointer items-center text-small">
                And {count - NAMES_SHOWN} more
              </summary>
              <ul className="flex max-h-48 flex-wrap gap-1.5 overflow-y-auto">
                {places.slice(NAMES_SHOWN).map((place) => (
                  <PlaceChip key={place.id} place={place} />
                ))}
              </ul>
            </details>
          ) : null}
        </>
      ) : null}
      {isGain ? <ConfettiBurst key={planKey} /> : null}
    </div>
  );
}

function PlaceChip({ place }: { readonly place: Network["destinations"][number] }) {
  return (
    <li className="af-spring-in flex max-w-full min-w-0 items-center gap-1.5 rounded-full bg-success-soft py-1 pr-3 pl-1.5 text-caption font-semibold text-ink">
      <Icon
        drawing={placeCategory(place.category).drawing}
        className="size-4.5 shrink-0 text-success"
      />
      <span className="truncate">{placeName(place)}</span>
    </li>
  );
}
