import { Check, RotateCcw, X } from "lucide-react";
import { useInView } from "motion/react";
import { useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Traveler } from "@/components/ui/Traveler";
import type { Lane, LaneMark } from "./trip-lane";

/** Seconds to cross a whole lane, and the least a short way takes. */
const CROSSING_S = 1.7;
const SHORTEST_S = 0.7;
/** The first traveler sets off once the lanes are on screen, the second when the first is done. */
const FIRST_WAIT_S = 0.35;
const BETWEEN_S = 0.5;

export const crossing = (lane: Lane) => Math.max(SHORTEST_S, CROSSING_S * lane.reach);
const seconds = (value: number) => `${value.toFixed(2)}s`;

/**
 * The trip today and after the repairs, one after the other: how far the traveler gets, and what
 * stops them. The sentence with each lane says the same in words. Nobody sets off before the
 * lanes are on screen.
 */
export function TripLanes({
  profileId,
  lanes,
  children,
}: {
  readonly profileId: string;
  readonly lanes: readonly { readonly lane: Lane; readonly text: ReactNode }[];
  /** More list items, after the lanes. */
  readonly children?: ReactNode;
}) {
  const ref = useRef<HTMLOListElement>(null);
  const isShown = useInView(ref, { once: true, amount: 0.3 });
  const [replays, setReplays] = useState(0);
  return (
    <>
      <ol
        ref={ref}
        className={`mt-6 grid gap-x-8 gap-y-8 lg:grid-cols-2 ${isShown ? "" : "af-wait"}`}
      >
        {lanes.map(({ lane, text }, index) => (
          <li key={index} className="min-w-0">
            <LanePicture
              key={replays}
              profileId={profileId}
              lane={lane}
              wait={lanes
                .slice(0, index)
                .reduce((sum, earlier) => sum + crossing(earlier.lane) + BETWEEN_S, FIRST_WAIT_S)}
            />
            <p className="mt-4 text-lead text-ink">{text}</p>
          </li>
        ))}
        {children}
      </ol>
      <button
        type="button"
        onClick={() => setReplays((count) => count + 1)}
        className="af-button-secondary mt-6 motion-reduce:hidden"
      >
        <RotateCcw aria-hidden="true" className="size-5" />
        Play the trip again
      </button>
    </>
  );
}

export function LanePicture({
  profileId,
  lane,
  wait,
}: {
  readonly profileId: string;
  readonly lane: Lane;
  readonly wait: number;
}) {
  const travel = crossing(lane);
  const isOpen = lane.end === "arrives";
  const arrival = { animationDelay: seconds(wait + travel) };
  return (
    <div
      aria-hidden="true"
      style={{ "--travel": seconds(travel), "--wait": seconds(wait) } as CSSProperties}
      className="af-night relative h-36 overflow-hidden rounded-card px-9 sm:h-40 sm:px-11"
    >
      <div className="relative h-full" style={{ width: `${lane.length * 100}%` }}>
        {/* The street, and the part of it that was travelled. */}
        <div className="absolute inset-x-0 bottom-12 h-1 rounded-full bg-line" />
        <div
          style={{ width: `${lane.reach * 100}%` }}
          className={`af-trail absolute bottom-12 left-0 h-1.5 rounded-full ${
            isOpen
              ? "bg-route shadow-[0_0_18px_2px_color-mix(in_srgb,var(--color-route)_55%,transparent)]"
              : "bg-[repeating-linear-gradient(90deg,var(--color-ink)_0_10px,transparent_10px_17px)]"
          }`}
        />
        <End letter="A" at={0} />
        <End letter="B" at={1}>
          {isOpen ? (
            <span
              style={arrival}
              className="af-ring absolute -inset-2 rounded-full border-3 border-route"
            />
          ) : null}
        </End>
        {lane.marks.map((mark) => (
          <Mark key={mark.id} mark={mark} lane={lane} wait={wait} travel={travel} />
        ))}
        {lane.end === "out of range" ? (
          <span
            style={{ left: `${lane.reach * 100}%`, ...arrival }}
            className="af-fade absolute bottom-7 -translate-x-1/2 text-caption font-semibold whitespace-nowrap text-error"
          >
            Out of range
          </span>
        ) : null}
        <div
          // Stops with the front wheel at the sign, not under it.
          style={{ width: `calc(${lane.reach * 100}% - ${isOpen ? "0.25rem" : "1.6rem"})` }}
          className="af-travel absolute bottom-[3.2rem] left-0 h-20"
        >
          <Traveler
            profileId={profileId}
            className="absolute right-0 bottom-0 h-full w-auto translate-x-[22%]"
          />
        </div>
      </div>
    </div>
  );
}

/** A letter hanging under its end of the street, like the pins on the map. */
function End({
  letter,
  at,
  children,
}: {
  readonly letter: string;
  readonly at: number;
  readonly children?: ReactNode;
}) {
  return (
    <span
      style={{ left: `${at * 100}%` }}
      className="absolute bottom-3 grid size-7 -translate-x-1/2 place-items-center rounded-full bg-ink text-small font-extrabold text-well"
    >
      {letter}
      {children}
    </span>
  );
}

function Mark({
  mark,
  lane,
  wait,
  travel,
}: {
  readonly mark: LaneMark;
  readonly lane: Lane;
  readonly wait: number;
  readonly travel: number;
}) {
  const reached = seconds(wait + travel * Math.min(1, mark.at / lane.reach));
  const place = { left: `${mark.at * 100}%` };
  if (mark.kind === "passable")
    return (
      <span
        style={place}
        className="absolute bottom-[2.9rem] size-3 -translate-x-1/2 rounded-full border-2 border-control bg-well"
      />
    );
  const isRepaired = mark.kind === "repaired";
  const isStop = lane.end === "blocked" && mark.at === lane.reach;
  return (
    <span
      style={place}
      className="absolute bottom-[3.2rem] flex -translate-x-1/2 flex-col items-center"
    >
      <span
        style={{ animationDelay: isStop || isRepaired ? reached : undefined }}
        className={`flex flex-col items-center ${isStop ? "af-shake" : isRepaired ? "af-strike" : ""}`}
      >
        <span
          className={`grid size-8 place-items-center rounded-full ${
            isRepaired
              ? "bg-lamp text-on-lamp shadow-[0_0_26px_6px_color-mix(in_srgb,var(--color-lamp)_50%,transparent)]"
              : "border-3 border-error bg-well text-error"
          }`}
        >
          {isRepaired ? (
            <Check className="size-5" strokeWidth={3.5} />
          ) : (
            <X className="size-4.5" strokeWidth={3.5} />
          )}
        </span>
        <span className={`h-7 w-1 ${isRepaired ? "bg-lamp" : "bg-error"}`} />
      </span>
    </span>
  );
}
