"use client";

import { useInView } from "motion/react";
import { useLayoutEffect, useRef, useState } from "react";
import { usePrefersReducedMotion } from "@/components/motion/use-prefers-reduced-motion";
import { Segments } from "@/components/ui/Segments";
import {
  recommended,
  repairName,
  repairSummary,
  type Network,
  type Plan,
} from "@/lib/planning-api";
import {
  costText,
  FRAME,
  MARKER_HEIGHT,
  markerFoot,
  noRepairReason,
  resultKey,
  shownRepairs,
  targetShare,
  tripOf,
  type ShownRepair,
} from "./intersection";
import { IntersectionDrawing } from "./IntersectionDrawing";
import type { PlanView } from "./plan-pins";
import { playRepairs } from "./play-repairs";
import { RepairStage, spotKey } from "./RepairStage";

const VIEWS = [
  { value: "before", label: "Before" },
  { value: "after", label: "After" },
] as const;
const DETAIL_ID = "repair-detail";
/** The share of the picture that is on the screen when its repairs start. */
const WATCHED = 0.45;

/** The repairs one result pays for, built up close on a made-up intersection. */
export function RepairIntersection({
  plan,
}: {
  /** The latest finished plan; it stays while the next one is worked out. */
  readonly plan: Plan;
}) {
  const key = resultKey(plan);
  const count = recommended(plan).selected_repair_ids.length;
  const shown = shownRepairs(plan);
  const repairs = shown.filter(({ isSelected }) => isSelected);
  const isStill = usePrefersReducedMotion();
  const drawingRef = useRef<SVGSVGElement>(null);
  const stopRef = useRef(() => {});
  const figureRef = useRef<HTMLElement>(null);
  const isWatched = useInView(figureRef, { once: true, amount: WATCHED });
  const [view, setView] = useState<PlanView>("after");
  const [pickedId, setPickedId] = useState<string | null>(null);
  // Every new result starts by showing what it does.
  const [shownKey, setShownKey] = useState(key);
  if (key !== shownKey) {
    setShownKey(key);
    setView("after");
  }

  // Before the browser paints, so the end never flashes up first. React stops the old result's
  // repairs before it starts the new ones.
  useLayoutEffect(() => {
    if (isStill || !drawingRef.current) return;
    const stop = playRepairs(drawingRef.current);
    stopRef.current = stop;
    return stop;
  }, [key, isStill]);

  const picked = repairs.find(({ id }) => id === pickedId);
  const trip = tripOf(plan);
  const target = targetShare(repairs.map(({ spot }) => spot));
  return (
    <section
      aria-labelledby="intersection-heading"
      className="flex min-w-0 flex-col gap-4 p-5 sm:p-7"
    >
      <div className="flex min-h-13 flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <div>
          <h3 id="intersection-heading" className="af-h3">
            The repairs up close
          </h3>
          <p className="mt-1 text-small text-muted">
            {count} of {plan.network.repairs.length} possible repairs selected (modeled)
          </p>
        </div>
        {count ? (
          <Segments
            label="Show the intersection before or after the repairs"
            segments={VIEWS}
            value={view}
            onChange={(next) => {
              stopRef.current();
              setView(next);
            }}
          />
        ) : null}
      </div>
      <figure ref={figureRef}>
        <RepairStage
          repairs={shown}
          isRepaired={view === "after" && isWatched}
          trip={trip}
          picked={picked?.spot ?? null}
          drawing={<IntersectionDrawing ref={drawingRef} repairs={shown} view={view} />}
        >
          {repairs.map((repair) => (
            <Hotspot
              key={repair.id}
              repair={repair}
              network={plan.network}
              share={target}
              isRepaired={view === "after"}
              isPicked={repair === picked}
              onPick={() => setPickedId(repair === picked ? null : repair.id)}
            />
          ))}
        </RepairStage>
        <figcaption className="mt-2 text-caption text-muted">
          Modeled illustration, not a real place: one intersection stands in for repairs across the
          city.
          {trip === "none"
            ? ""
            : " The traveler stands for the wheelchair trips these repairs open in the model."}
          {shown.length > repairs.length ? " Barricades stand for barriers this plan leaves." : ""}
          {count > repairs.length
            ? ` Showing ${repairs.length} of ${count}; the list below has them all.`
            : ""}
        </figcaption>
      </figure>
      {count ? (
        <div
          id={DETAIL_ID}
          aria-live="polite"
          className="af-divider min-h-36 border-t pt-4 text-small"
        >
          {picked ? (
            <Detail repair={picked} network={plan.network} />
          ) : (
            <p className="text-muted">
              Choose a numbered marker to see what that repair costs, what it fixes and where its
              price comes from.
            </p>
          )}
        </div>
      ) : (
        <p className="rounded-card bg-info-soft p-4 text-ink">
          Nothing changes at this intersection. {noRepairReason(plan)}
        </p>
      )}
    </section>
  );
}

const percent = (value: number, whole: number) => `${(value / whole) * 100}%`;

function Hotspot({
  repair: { id, spot },
  network,
  share,
  isRepaired,
  isPicked,
  onPick,
}: {
  readonly repair: ShownRepair;
  readonly network: Network;
  /** How wide its target can be, as a share of the drawing. */
  readonly share: number;
  readonly isRepaired: boolean;
  readonly isPicked: boolean;
  readonly onPick: () => void;
}) {
  const [x, y] = markerFoot(spot);
  const name = repairName(network, id);
  const looks = isRepaired
    ? "bg-lamp text-on-lamp"
    : "bg-well text-error shadow-[inset_0_0_0_2px_var(--color-error)]";
  return (
    <button
      type="button"
      data-spot={spotKey(spot)}
      aria-pressed={isPicked}
      aria-controls={DETAIL_ID}
      aria-label={`Details of ${name}`}
      onClick={onPick}
      style={{
        left: percent(x - FRAME.left, FRAME.width),
        top: percent(y - MARKER_HEIGHT - FRAME.top, FRAME.height),
        width: `clamp(1.5rem, ${share * 100}cqw, 2.75rem)`,
      }}
      className="group absolute grid aspect-square -translate-1/2 cursor-pointer touch-manipulation place-items-center rounded-full"
    >
      <span
        className={`grid size-7 max-h-full max-w-full place-items-center rounded-full text-caption font-extrabold tabular-nums transition-[scale] duration-150 group-hover:scale-115 ${looks} ${
          isPicked ? "scale-115 outline-3 outline-offset-2 outline-ink" : ""
        }`}
      >
        {name.replace(/\D+/g, "")}
      </span>
    </button>
  );
}

function Detail({
  repair: { id },
  network,
}: {
  readonly repair: ShownRepair;
  readonly network: Network;
}) {
  const sources = network.repairs.find((repair) => repair.id === id)?.cost_sources ?? [];
  const source = sources.find(({ tier }) => tier === "typical") ?? sources[0];
  const rows = [
    { label: "Type", value: repairSummary(network, id) },
    { label: "Modeled cost", value: costText(network, id) },
    {
      label: "Price source",
      value: source ? (
        <a className="af-link" href={source.url}>
          {source.name}
        </a>
      ) : (
        "Not listed for this repair"
      ),
    },
  ];
  return (
    <>
      <h4 className="font-semibold text-ink">{repairName(network, id)}</h4>
      <dl className="mt-2 grid gap-x-4 gap-y-1.5 sm:grid-cols-[auto_minmax(0,1fr)]">
        {rows.map(({ label, value }) => (
          <div key={label} className="contents">
            <dt className="text-muted">{label}</dt>
            <dd className="min-w-0 break-words text-ink">{value}</dd>
          </div>
        ))}
      </dl>
    </>
  );
}
