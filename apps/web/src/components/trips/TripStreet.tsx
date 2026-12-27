"use client";

import { useEffect, type CSSProperties } from "react";
import { SceneCanvas } from "@/components/scene/SceneCanvas";
import type { SideScene } from "@/components/scene/side-scene";
import { useScene } from "@/components/scene/use-scene";
import { Icon } from "@/components/ui/Icon";
import { Traveler } from "@/components/ui/Traveler";
import { PURPOSES, type Purpose } from "@/lib/trips-api";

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

const buildTrip = async (
  canvas: HTMLCanvasElement,
  {
    box,
    isStill,
    onSettled,
  }: { readonly box: HTMLElement; readonly isStill: boolean; readonly onSettled: () => void },
): Promise<SideScene> => {
  const { createSideScene } = await import("@/components/scene/side-scene");
  const badge = box.querySelector<HTMLElement>("[data-badge]");
  return createSideScene(canvas, { kind: "trip", isStill, onSettled, badge });
};

type TripStreetProps = {
  readonly hasStart: boolean;
  readonly hasEnd: boolean;
  readonly purpose?: Purpose | "";
  readonly className?: string;
};

/**
 * The street between the two ends of a trip. Every choice lights more of it and brings the
 * traveler closer; with all of them made, they arrive. Drawn in 3D where the browser can, and
 * as a flat street elsewhere. Decorative: the form says the same.
 */
export function TripStreet({ hasStart, hasEnd, purpose, className = "" }: TripStreetProps) {
  const choices = Number(hasStart) + Number(hasEnd) + Number(Boolean(purpose));
  const lit = Math.floor((choices / CHOICES) * LAMP_COUNT);
  const reach = (choices - 1) / (CHOICES - 1);
  const show = (scene: SideScene | null) =>
    scene?.setTrip(hasStart ? Math.max(0, reach) : null, {
      start: hasStart,
      end: hasEnd,
      lamps: lit,
    });
  const { boxRef, canvasRef, canvasKey, sceneRef, state, isFlat } = useScene({
    build: buildTrip,
    onReady: show,
  });
  const isReady = state !== "drawing";
  useEffect(() => show(sceneRef.current));
  return (
    <div
      ref={boxRef}
      aria-hidden="true"
      className={`${isFlat ? "af-dusk" : "af-dusk-street"} af-night relative isolate h-56 overflow-hidden sm:h-64 ${className}`}
    >
      {/* As low as the street itself, so that words over the picture stay over the sky. */}
      <div className="absolute inset-x-0 bottom-0 h-56 sm:h-64">
        <SceneCanvas
          key={canvasKey}
          ref={canvasRef}
          sceneRef={sceneRef}
          state={state}
          onLean={(x, y) => sceneRef.current?.lean(x, y)}
          className="absolute inset-0 size-full mask-t-from-72%"
        />
        <span
          data-badge=""
          className={`pointer-events-none absolute top-0 left-0 grid size-9 place-items-center rounded-full sm:size-11 ${isReady ? "" : "invisible"} ${purpose ? "" : "border-2 border-dashed border-control"}`}
        >
          {purpose ? <PurposeBadge key={purpose} purpose={purpose} /> : null}
        </span>
      </div>
      <div data-stand-in="" className={isFlat ? "contents" : "hidden"}>
        <svg
          viewBox="0 0 100 20"
          preserveAspectRatio="none"
          className="absolute inset-x-0 bottom-10 -z-10 h-20 w-full fill-canvas/55"
        >
          <path d={FAR_ROOFS} />
        </svg>
        {/* The sidewalk and the road in front of it. */}
        <div className="absolute inset-x-0 bottom-0 h-10 border-t-4 border-control bg-well" />
        <div className="absolute inset-x-0 bottom-3.5 h-1 bg-[repeating-linear-gradient(90deg,var(--color-line)_0_34px,transparent_34px_62px)]" />

        <div className="absolute inset-x-4 bottom-10 flex items-end sm:inset-x-10">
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
            className="af-travel absolute right-34 bottom-10 left-20 h-18 sm:h-20 transition-transform duration-[1500ms] ease-in-out sm:left-40 sm:right-52"
            style={
              {
                "--travel": "1.7s",
                transform: `translateX(${(reach - 1) * HUNDRED}%)`,
                // Only until it has played, so the next choice can move them on from here.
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
      </div>
    </div>
  );
}

function PurposeBadge({ purpose }: { readonly purpose: Purpose }) {
  return (
    <span className="af-spring-in grid size-full place-items-center rounded-full bg-ink text-well shadow-[0_0_34px_color-mix(in_srgb,var(--color-ink)_35%,transparent)]">
      <Icon drawing={PURPOSES[purpose].drawing} className="size-3/5" />
    </span>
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
      <path d={openings} className="fill-well/75" />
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
        <path d={openings} className="fill-well/75" />
        {isLit ? <path d={openings} className="af-strike fill-lamp-hot" /> : null}
      </svg>
      <span
        className={`absolute top-[13%] left-1/2 grid size-10 -translate-x-1/2 place-items-center rounded-full sm:size-12 ${purpose ? "" : "border-2 border-dashed border-control"}`}
      >
        {purpose ? <PurposeBadge key={purpose} purpose={purpose} /> : null}
      </span>
    </div>
  );
}
