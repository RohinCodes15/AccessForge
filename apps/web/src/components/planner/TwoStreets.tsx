"use client";

import { RotateCcw } from "lucide-react";
import { useState, type ReactNode } from "react";
import { RidePicture } from "@/components/routing/RidePicture";
import type { Lane } from "@/components/routing/trip-lane";
import { LanePicture } from "@/components/routing/TripLanes";
import { Badge } from "@/components/ui/Badge";
import { formatNumber, repairNames, type MethodPlan, type Plan } from "@/lib/planning-api";
import { profileLabel } from "@/lib/routing-api";
import { twoStreets } from "./two-streets";

const STAND_IN_WAIT_S = 0.35;

/** One trip, twice: repairs ranked one by one, and repairs chosen together, for the same budget. */
export function TwoStreets({ plan }: { readonly plan: Plan }) {
  const [replays, setReplays] = useState(0);
  const streets = twoStreets(plan);
  if (!streets) return null;
  const { trip, together, oneAtATime } = streets;
  const budget = `${plan.currency === "USD" ? "$" : ""}${formatNumber(plan.budget)}${plan.currency === "USD" ? "" : " cost units"}`;
  const funded = (chosen: MethodPlan) => repairNames(plan.network, chosen.selected_repair_ids);
  return (
    <section aria-labelledby="two-streets-heading" className="af-card p-5 sm:p-7">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h3 id="two-streets-heading" className="af-h3">
            Same money, two streets
          </h3>
          <p className="mt-2 max-w-[62ch] text-muted">
            The same trip for a {profileLabel(trip.profile_id).toLowerCase()} and the same budget of{" "}
            {budget}. Only the way of choosing repairs differs.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setReplays((count) => count + 1)}
          className="af-button-secondary motion-reduce:hidden"
        >
          <RotateCcw aria-hidden="true" className="size-5" />
          Play both trips again
        </button>
      </div>
      <ul className="mt-6 grid gap-x-6 gap-y-8 md:grid-cols-2">
        <Street
          title="One repair at a time"
          isOpen={false}
          lane={oneAtATime.lane}
          profileId={trip.profile_id}
          replays={replays}
        >
          {oneAtATime.plan.selected_repair_ids.length === 0
            ? "It funds nothing. Each repair is judged alone, and no single one raises modeled access."
            : `It funds ${funded(oneAtATime.plan)}, and the trip still meets a barrier.`}
        </Street>
        <Street
          title="Chosen together"
          isOpen
          lane={together.lane}
          profileId={trip.profile_id}
          replays={replays}
        >
          It funds {funded(together.plan)} as a group, and the whole way is clear in the model.
        </Street>
      </ul>
      <p className="mt-6 text-small text-muted">
        {plan.synthetic ? "This is a made-up network. " : ""}The streets are drawn, not mapped.
      </p>
    </section>
  );
}

function Street({
  title,
  isOpen,
  lane,
  profileId,
  replays,
  children,
}: {
  readonly title: string;
  readonly isOpen: boolean;
  readonly lane: Lane;
  readonly profileId: string;
  readonly replays: number;
  readonly children: ReactNode;
}) {
  return (
    <li className="min-w-0">
      <RidePicture
        lanes={[lane]}
        replays={replays}
        profileId={profileId}
        what={`trip: ${title}`}
        className="aspect-4/3 rounded-card"
      >
        <div className="grid h-full items-center px-3">
          <LanePicture key={replays} profileId={profileId} lane={lane} wait={STAND_IN_WAIT_S} />
        </div>
      </RidePicture>
      <h4 className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 text-lead font-semibold text-ink">
        {title}
        <Badge label={isOpen ? "Modeled: trip opens" : "Modeled: still blocked"} tone="modeled" />
      </h4>
      <p className="mt-1 text-muted">{children}</p>
    </li>
  );
}
