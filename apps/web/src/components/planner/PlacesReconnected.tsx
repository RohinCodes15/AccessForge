"use client";

import { m } from "motion/react";
import { useMemo } from "react";
import { usePrefersReducedMotion } from "@/components/motion/use-prefers-reduced-motion";
import { ConfettiBurst } from "@/components/ui/ConfettiBurst";
import { Odometer } from "@/components/ui/Odometer";
import { placesReconnected } from "@/lib/places-reconnected";
import type { Network } from "@/lib/planning-api";

const JUMP = { type: "spring", stiffness: 420, damping: 13 } as const;

/** The number a plan is judged by. It springs up, with one burst, each time a plan finishes. */
export function PlacesReconnected({
  network,
  repairIds,
  planKey,
}: {
  readonly network: Network;
  readonly repairIds: readonly string[];
  /** Changes with every finished plan, so each one gets its moment. */
  readonly planKey: string;
}) {
  const isInstant = usePrefersReducedMotion();
  const count = useMemo(() => placesReconnected(network, repairIds).length, [network, repairIds]);
  return (
    <div className="relative rounded-xl bg-ink px-5 py-4 text-surface">
      <p className="flex items-end gap-3">
        <m.span
          key={planKey}
          initial={isInstant ? false : { scale: 0.3, y: 18 }}
          animate={{ scale: 1, y: 0 }}
          transition={JUMP}
          className="inline-block origin-bottom-left font-display text-7xl leading-none font-bold text-marker"
        >
          <Odometer text={String(count)} />
        </m.span>{" "}
        <span className="pb-1.5 font-display text-2xl leading-none font-semibold">
          {count === 1 ? "place" : "places"} reconnected
        </span>
      </p>
      <p className="mt-2 text-sm leading-snug text-sidebar-muted">
        Modeled: listed places that at least one home can newly reach by wheelchair.
      </p>
      {count > 0 ? <ConfettiBurst key={planKey} /> : null}
    </div>
  );
}
