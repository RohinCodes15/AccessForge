"use client";

import { RotateCcw } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Segments } from "@/components/ui/Segments";
import { RidePicture } from "./RidePicture";
import { rideWords } from "./ride-words";
import type { Lane } from "./trip-lane";
import { LanePicture } from "./TripLanes";

const STAND_IN_WAIT_S = 0.35;
type When = "today" | "after";

/**
 * The trip through the eyes of the person who makes it, today and after the repairs. Without
 * `after` there is nothing to repair, and only today to show.
 */
export function RouteRide({
  profileId,
  today,
  after,
  children,
}: {
  readonly profileId: string;
  readonly today: Lane;
  readonly after?: Lane;
  /** The answer in words, as list items. */
  readonly children: ReactNode;
}) {
  const [when, setWhen] = useState<When>("today");
  const [replays, setReplays] = useState(0);
  const lane = when === "after" && after ? after : today;
  return (
    <>
      {after ? (
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
          <Segments<When>
            label="Show the trip"
            segments={[
              { value: "today", label: "Today" },
              { value: "after", label: "After repairs" },
            ]}
            value={when}
            onChange={setWhen}
            className="w-full sm:w-80"
          />
          <button
            type="button"
            onClick={() => setReplays((count) => count + 1)}
            className="af-button-secondary motion-reduce:hidden"
          >
            <RotateCcw aria-hidden="true" className="size-5" />
            Play the trip again
          </button>
        </div>
      ) : null}
      <RidePicture
        lanes={after ? [today, after] : [today]}
        shown={when === "today" ? 0 : 1}
        replays={replays}
        profileId={profileId}
        className="mt-4 aspect-4/3 rounded-card sm:aspect-video lg:aspect-21/9"
      >
        <div className="grid h-full items-center px-4">
          <LanePicture
            key={`${when}-${replays}`}
            profileId={profileId}
            lane={lane}
            wait={STAND_IN_WAIT_S}
          />
        </div>
      </RidePicture>
      <p aria-live="polite" className="mt-4 text-lead font-semibold text-ink">
        {rideWords(lane)}
      </p>
      <p className="mt-1 text-small text-muted">
        The street is drawn, not mapped.
        {lane.marks.length ? " It shows the kind of each barrier, not its place or size." : null}
      </p>
      <ul className="mt-6 grid gap-x-8 gap-y-5 lg:grid-cols-2">{children}</ul>
    </>
  );
}
