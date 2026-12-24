"use client";

import { useId, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import { usePrefersReducedMotion } from "@/components/motion/use-prefers-reduced-motion";
import { Icon } from "@/components/ui/Icon";
import { Traveler } from "@/components/ui/Traveler";
import { PURPOSES, type Purpose } from "@/lib/trips-api";
import styles from "./trip-street.module.css";

const LAMP_COUNT = 5;
const CHOICES = 3;
const HUNDRED = 100;
/** A roofline far behind the street, stretched to any width. */
const FAR_ROOFS =
  "M0 20V11h5V6h6v7h5V8h4V3h7v10h5V9h7v5h4V5h6v8h7V7h4v5h6V2h7v11h5V8h6v5h5V6h6v8h5v6z";
/** Windows of the two buildings, as columns and rows. */
const START_WINDOWS = "M22 34h16v16H22zM52 34h16v16H52zM22 62h16v16H22zM52 62h16v16H52z";
const END_WINDOWS =
  "M16 78h14v16H16zM40 78h14v16H40zM98 78h14v16H98zM122 78h14v16h-14zM16 108h14v16H16zM40 108h14v16H40zM98 108h14v16H98zM122 108h14v16h-14z";

export const LIFT_PX = 12;
export const LIFT_DURATION_MS = 250;
export const ROUTE_DRAW_DURATION_MS = 400;

export const LANDMARK_TYPES: readonly {
  readonly purpose: Purpose;
  readonly name: string;
}[] = [
  { purpose: "essential_services", name: "Essential services" },
  { purpose: "public_transit", name: "Public transit" },
  { purpose: "education", name: "School or library" },
  { purpose: "recreation", name: "Park or rec center" },
  { purpose: "community_access", name: "Community" },
];

type TripStreetProps = {
  readonly hasStart: boolean;
  readonly hasEnd: boolean;
  readonly purpose?: Purpose | "";
  readonly startName?: string;
  readonly endName?: string;
  readonly onSelectPurpose?: (purpose: Purpose) => void;
  readonly className?: string;
};

/**
 * The street between the two ends of a trip. On the nomination banner (`onSelectPurpose` set),
 * landmark types lift 12 px over 250 ms when chosen and reverse when replaced; once both
 * endpoints are set, a dashed A–B line draws over 400 ms labeled illustrative.
 */
export function TripStreet({
  hasStart,
  hasEnd,
  purpose = "",
  startName,
  endName,
  onSelectPurpose,
  className = "",
}: TripStreetProps) {
  const prefersReducedMotion = usePrefersReducedMotion();
  const clipId = useId();
  const [tracked, setTracked] = useState<{
    readonly current: Purpose | "";
    readonly previous: Purpose | "";
  }>({ current: purpose, previous: "" });
  const buttonRefs = useRef<Array<HTMLButtonElement | null>>([]);

  if (tracked.current !== purpose) {
    setTracked({ current: purpose, previous: tracked.current });
  }

  const previousPurpose = tracked.previous;
  const isInteractive = Boolean(onSelectPurpose);
  const hasBothEnds = hasStart && hasEnd;
  const choices = Number(hasStart) + Number(hasEnd) + Number(Boolean(purpose));
  const lit = Math.floor((choices / CHOICES) * LAMP_COUNT);
  const reach = (choices - 1) / (CHOICES - 1);

  function handleLandmarkKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    if (!onSelectPurpose) return;
    let nextIndex: number | null = null;
    if (event.key === "ArrowRight" || event.key === "ArrowDown") {
      nextIndex = (index + 1) % LANDMARK_TYPES.length;
    } else if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
      nextIndex = (index - 1 + LANDMARK_TYPES.length) % LANDMARK_TYPES.length;
    } else if (event.key === "Home") {
      nextIndex = 0;
    } else if (event.key === "End") {
      nextIndex = LANDMARK_TYPES.length - 1;
    }
    if (nextIndex === null) return;
    event.preventDefault();
    const target = LANDMARK_TYPES[nextIndex];
    onSelectPurpose(target.purpose);
    buttonRefs.current[nextIndex]?.focus();
  }

  return (
    <div
      aria-hidden={isInteractive ? undefined : true}
      className={`af-dusk relative isolate min-h-56 overflow-hidden sm:min-h-64 ${className}`}
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 100 20"
        preserveAspectRatio="none"
        className="pointer-events-none absolute inset-x-0 bottom-10 -z-10 h-20 w-full fill-canvas/55"
      >
        <path d={FAR_ROOFS} />
      </svg>
      {/* The sidewalk and the road in front of it. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-10 border-t-4 border-control bg-abyss"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-3.5 h-1 bg-[repeating-linear-gradient(90deg,var(--color-line)_0_34px,transparent_34px_62px)]"
      />

      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-4 bottom-10 flex items-end sm:inset-x-10"
      >
        <StartBuilding isLit={hasStart} />
        <div className="flex min-w-0 flex-1 items-end justify-around">
          {Array.from({ length: LAMP_COUNT }, (_, index) => (
            <Lamp key={index} index={index} isLit={index < lit} />
          ))}
        </div>
        <EndBuilding isLit={hasEnd} purpose={purpose} />
      </div>

      {hasStart ? (
        <div
          aria-hidden="true"
          className="af-travel pointer-events-none absolute right-34 bottom-10 left-20 h-18 transition-transform duration-[1500ms] ease-in-out sm:right-52 sm:left-40 sm:h-20"
          style={
            {
              "--travel": "1.7s",
              transform: `translateX(${(reach - 1) * HUNDRED}%)`,
              animationFillMode: "backwards",
            } as CSSProperties
          }
        >
          <Traveler
            key={choices}
            profileId="wheelchair"
            className="absolute right-0 bottom-0 h-full w-auto translate-x-1/2"
          />
        </div>
      ) : null}

      {hasBothEnds ? (
        <IllustrativeRoute
          clipId={clipId}
          startName={startName}
          endName={endName}
          prefersReducedMotion={prefersReducedMotion}
        />
      ) : null}

      {isInteractive ? (
        <div className="relative z-20 flex flex-col justify-end px-4 pt-32 pb-14 sm:px-8 sm:pt-36 sm:pb-16">
          <div
            role="group"
            aria-label="Landmark types"
            className="grid grid-cols-2 gap-2.5 sm:grid-cols-5 sm:gap-3"
          >
            {LANDMARK_TYPES.map(({ purpose: key, name }, index) => {
              const isSelected = purpose === key;
              const isReversed = !isSelected && previousPurpose === key;
              const { drawing, tone } = PURPOSES[key];
              return (
                <div key={key} className="relative flex flex-col items-center">
                  <button
                    ref={(node) => {
                      buttonRefs.current[index] = node;
                    }}
                    type="button"
                    aria-pressed={isSelected}
                    data-purpose={key}
                    data-lifted={isSelected ? "true" : "false"}
                    data-reversed={isReversed ? "true" : undefined}
                    data-reduced-motion={prefersReducedMotion ? "true" : undefined}
                    onClick={() => onSelectPurpose?.(key)}
                    onKeyDown={(event) => handleLandmarkKeyDown(event, index)}
                    className={`${styles.landmark} group relative flex min-h-14 w-full cursor-pointer touch-manipulation flex-col items-center justify-center gap-1.5 rounded-control border px-2.5 py-2.5 text-center shadow-[0_6px_0_rgb(3_18_26/0.75)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lamp ${
                      isSelected
                        ? "border-lamp bg-surface/95 text-ink shadow-[0_14px_24px_rgb(3_18_26/0.65),0_0_0_1px_var(--color-lamp)]"
                        : "border-line/80 bg-raised/90 text-ink/90 hover:border-lamp/70 hover:bg-surface/90"
                    }`}
                  >
                    <Icon
                      drawing={drawing}
                      aria-hidden="true"
                      className={`size-5 shrink-0 ${isSelected ? "text-lamp" : tone}`}
                    />
                    <span className="text-xs leading-tight font-semibold">{name}</span>
                  </button>
                  <span
                    aria-hidden="true"
                    data-lifted={isSelected ? "true" : "false"}
                    data-reduced-motion={prefersReducedMotion ? "true" : undefined}
                    className={`${styles.shadow} mt-1.5 h-1.5 w-4/5 rounded-full bg-abyss/80 blur-[1px]`}
                  />
                </div>
              );
            })}
          </div>
        </div>
      ) : null}
    </div>
  );
}

function IllustrativeRoute({
  clipId,
  startName,
  endName,
  prefersReducedMotion,
}: {
  readonly clipId: string;
  readonly startName?: string;
  readonly endName?: string;
  readonly prefersReducedMotion: boolean;
}) {
  const fromText = startName ? `A: ${startName}` : "A";
  const toText = endName ? `B: ${endName}` : "B";
  return (
    <div
      data-testid="illustrative-route"
      className="pointer-events-none relative z-10 mx-4 mt-24 mb-2 flex flex-col gap-1.5 sm:mx-10 sm:mt-28"
    >
      <div className="flex items-center justify-between gap-2 text-xs font-semibold text-ink">
        <span className="inline-flex max-w-[38%] items-center gap-1.5 truncate rounded-full border border-lamp/60 bg-abyss/85 px-2.5 py-0.5">
          <span aria-hidden="true" className="font-bold text-lamp">
            A
          </span>
          <span className="truncate">{startName ?? "Start"}</span>
        </span>
        <span
          data-testid="illustrative-route-label"
          className="shrink-0 rounded-full border border-line bg-abyss/90 px-2.5 py-0.5 text-[0.7rem] tracking-wide text-muted uppercase"
        >
          Illustrative
        </span>
        <span className="inline-flex max-w-[38%] items-center gap-1.5 truncate rounded-full border border-lamp/60 bg-abyss/85 px-2.5 py-0.5">
          <span aria-hidden="true" className="font-bold text-lamp">
            B
          </span>
          <span className="truncate">{endName ?? "End"}</span>
        </span>
      </div>
      <svg
        role="img"
        aria-label={`Illustrative dashed A to B line from ${fromText} to ${toText}`}
        viewBox="0 0 400 28"
        preserveAspectRatio="none"
        className="h-7 w-full overflow-visible"
      >
        <defs>
          <clipPath id={clipId}>
            <rect
              x={0}
              y={0}
              width={400}
              height={28}
              data-testid="illustrative-route-reveal"
              data-reduced-motion={prefersReducedMotion ? "true" : undefined}
              className={styles.routeReveal}
            />
          </clipPath>
        </defs>
        <g clipPath={`url(#${clipId})`}>
          <path
            data-testid="illustrative-route-line"
            d="M 14 20 Q 200 2 386 20"
            fill="none"
            stroke="var(--color-lamp)"
            strokeWidth={3}
            strokeLinecap="round"
            strokeDasharray="8 6"
          />
        </g>
        <circle cx={14} cy={20} r={5} className="fill-lamp stroke-abyss" strokeWidth={2} />
        <circle cx={386} cy={20} r={5} className="fill-lamp stroke-abyss" strokeWidth={2} />
      </svg>
    </div>
  );
}

function Lamp({ index, isLit }: { readonly index: number; readonly isLit: boolean }) {
  const order = { "--i": index } as CSSProperties;
  return (
    <svg
      viewBox="0 0 90 130"
      // Two on a phone, all of them where there is room.
      className={`h-26 w-auto shrink-0 max-sm:-mx-3 sm:h-34 ${index % 2 ? "" : "hidden sm:block"}`}
    >
      {isLit ? (
        <path d="M44 20L8 130h74L56 20z" className="af-strike fill-lamp/30" style={order} />
      ) : null}
      <path
        d="M26 130V26a14 14 0 0 1 14-14h2"
        className="fill-none stroke-control"
        strokeWidth={4}
        strokeLinecap="round"
      />
      <rect x={38} y={8} width={24} height={9} rx={4.5} className="fill-control" />
      {isLit ? (
        <rect
          x={38}
          y={8}
          width={24}
          height={9}
          rx={4.5}
          className="af-strike fill-lamp-hot"
          style={order}
        />
      ) : null}
    </svg>
  );
}

function StartBuilding({ isLit }: { readonly isLit: boolean }) {
  const openings = `${START_WINDOWS}M34 130V98h22v32z`;
  return (
    <svg viewBox="0 0 90 130" className="h-26 w-auto shrink-0 sm:h-36">
      <path d="M8 130V20h74v110z" className="fill-raised" />
      <path d="M2 24V14h86v10z" className="fill-line" />
      <path d={openings} className="fill-abyss/75" />
      {isLit ? <path d={openings} className="af-strike fill-lamp-hot" /> : null}
    </svg>
  );
}

function EndBuilding({
  isLit,
  purpose,
}: {
  readonly isLit: boolean;
  readonly purpose?: Purpose | "";
}) {
  const openings = `${END_WINDOWS}M62 170v-40h28v40z`;
  return (
    <div className="relative shrink-0">
      <svg viewBox="0 0 152 170" className="h-32 w-auto sm:h-46">
        <path d="M4 170V62h144v108z" className="fill-raised" />
        <path d="M44 62V12h64v50z" className="fill-raised" />
        <path d="M-2 66V56h156v10zM38 16V7h76v9z" className="fill-line" />
        <path d={openings} className="fill-abyss/75" />
        {isLit ? <path d={openings} className="af-strike fill-lamp-hot" /> : null}
      </svg>
      <span
        className={`absolute top-[13%] left-1/2 grid size-10 -translate-x-1/2 place-items-center rounded-full sm:size-12 ${purpose ? "" : "border-2 border-dashed border-control"}`}
      >
        {purpose ? (
          <span
            key={purpose}
            className="af-spring-in grid size-full place-items-center rounded-full bg-ink text-abyss shadow-[0_0_34px_rgb(241_246_243/0.35)]"
          >
            <Icon drawing={PURPOSES[purpose].drawing} className="size-3/5" />
          </span>
        ) : null}
      </span>
    </div>
  );
}
