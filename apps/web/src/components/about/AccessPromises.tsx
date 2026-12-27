"use client";

import { useInView } from "motion/react";
import { useEffect, useReducer, useRef, useState, type PointerEvent, type ReactNode } from "react";
import type { PromiseScene } from "@/components/scene/promise-scene";
import { placeInPicture } from "@/components/scene/SceneControls";
import { useScene } from "@/components/scene/use-scene";
import {
  ColorPanel,
  ErrorPanel,
  KeyboardPanel,
  ListPanel,
  MotionPanel,
  type PanelProps,
} from "./PromisePanels";
import { play, START, type Act } from "./promise-state";

const PROMISES = [
  {
    text: "Every map, diagram, and chart has an equivalent list or table.",
    Panel: ListPanel,
  },
  {
    text: "The site works with a keyboard, with a visible focus indicator.",
    Panel: KeyboardPanel,
  },
  { text: "Color is never the only way we show meaning.", Panel: ColorPanel },
  { text: "We respect your reduced-motion setting.", Panel: MotionPanel },
  {
    text: "Form errors are written out and announced to screen readers.",
    Panel: ErrorPanel,
  },
] as const satisfies readonly {
  readonly text: string;
  readonly Panel: (props: PanelProps) => ReactNode;
}[];
const COLOR = PROMISES.findIndex(({ Panel }) => Panel === ColorPanel);

const buildPromises =
  (onAct: (act: Act) => void) =>
  async (
    canvas: HTMLCanvasElement,
    { isStill, onSettled }: { readonly isStill: boolean; readonly onSettled: () => void },
  ): Promise<PromiseScene> => {
    const { createPromiseScene } = await import("@/components/scene/promise-scene");
    return createPromiseScene(canvas, { isStill, onSettled, onAct });
  };

/**
 * What the site does for access, each with a small working example of it. The examples stand along
 * one 3D street that stays in view, and the camera walks to the one being read or used. Where there
 * is no such street, or no room to keep it in view, each promise has its own picture of it.
 */
export function AccessPromises() {
  const [examples, act] = useReducer(play, START);
  const [part, setPart] = useState(0);
  const { boxRef, canvasRef, canvasKey, sceneRef, state, isFlat, isStill } = useScene({
    build: buildPromises(act),
    onReady: (scene) => {
      scene.show(examples);
      if (isHere) scene.goTo(part);
    },
  });
  // The first lamp waits for someone to see it.
  const isHere = useInView(boxRef, { once: true, amount: 0.5 });
  useEffect(() => sceneRef.current?.show(examples), [sceneRef, examples]);
  useEffect(() => {
    if (isHere) sceneRef.current?.goTo(part);
  }, [sceneRef, part, isHere]);
  const onPointerDown = (event: PointerEvent<HTMLCanvasElement>) => {
    if (event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    sceneRef.current?.press(...placeInPicture(event));
  };
  const onPointerMove = (event: PointerEvent<HTMLCanvasElement>) => {
    event.currentTarget.style.cursor = sceneRef.current?.point(...placeInPicture(event)) ?? "";
  };
  return (
    <div
      className={`relative mt-8 ${isFlat ? "" : "pinned:lg:mt-0 pinned:lg:grid pinned:lg:grid-cols-[minmax(0,5fr)_minmax(0,8fr)] pinned:lg:gap-12"}`}
    >
      <div
        className={
          isFlat
            ? // Still as large as ever, or a failed scene would seem to have come back into reach.
              "pointer-events-none invisible absolute inset-x-0 top-0 h-[34svh]"
            : "hidden pinned:sticky pinned:top-0 pinned:z-10 pinned:-mx-5 pinned:block pinned:bg-canvas pinned:px-5 pinned:pt-20 pinned:pb-3 pinned:sm:-mx-8 pinned:sm:px-8 pinned:lg:order-last pinned:lg:mx-0 pinned:lg:flex pinned:lg:h-dvh pinned:lg:flex-col pinned:lg:justify-center pinned:lg:px-0"
        }
      >
        <div
          ref={boxRef}
          aria-hidden="true"
          className="af-night relative h-[34svh] overflow-hidden rounded-panel lg:h-[70svh]"
        >
          <canvas
            key={canvasKey}
            ref={canvasRef}
            data-street={state}
            data-grey={(examples.isGrey && part === COLOR) || undefined}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={() => sceneRef.current?.release()}
            onPointerCancel={() => sceneRef.current?.cancel()}
            onPointerLeave={() => sceneRef.current?.leave()}
            className="absolute inset-0 size-full touch-pan-y transition-[opacity,filter] duration-700 data-grey:grayscale data-[street=drawing]:pointer-events-none data-[street=drawing]:opacity-0"
          />
        </div>
      </div>
      <ul className={isFlat ? "space-y-14" : "space-y-14 pinned:space-y-0 pinned:lg:pb-[12svh]"}>
        {PROMISES.map(({ text, Panel }, index) => (
          <Promised
            key={text}
            text={text}
            picture={index + 1}
            isFlat={isFlat}
            isGrey={examples.isGrey && index === COLOR}
            onHere={() => setPart(index)}
          >
            <Panel examples={examples} act={act} isStill={isStill} isFlat={isFlat} />
          </Promised>
        ))}
      </ul>
    </div>
  );
}

function Promised({
  text,
  picture,
  isFlat,
  isGrey,
  onHere,
  children,
}: {
  readonly text: string;
  readonly picture: number;
  readonly isFlat: boolean;
  readonly isGrey: boolean;
  readonly onHere: () => void;
  readonly children: ReactNode;
}) {
  const ref = useRef<HTMLLIElement>(null);
  // Below the middle, because on a phone the street takes the upper part of the window.
  const isRead = useInView(ref, { margin: "-60% 0px -40% 0px" });
  const hereRef = useRef(onHere);
  useEffect(() => {
    hereRef.current = onHere;
  }, [onHere]);
  useEffect(() => {
    if (isRead) hereRef.current();
  }, [isRead]);
  return (
    <li
      ref={ref}
      onFocus={onHere}
      className={`grid items-center gap-x-12 gap-y-5 md:grid-cols-[22rem_1fr] ${isFlat ? "" : "pinned:flex pinned:min-h-[58svh] pinned:flex-col pinned:items-start pinned:justify-center pinned:py-10 pinned:lg:min-h-[78svh]"}`}
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- already a small WebP */}
      <img
        src={`/pictures/promise-${picture}.webp`}
        alt=""
        width={960}
        height={720}
        loading="lazy"
        className={`af-night h-auto w-full rounded-panel transition-[filter] duration-700 ${isGrey ? "grayscale" : ""} ${isFlat ? "" : "pinned:hidden"}`}
      />
      <div className="flex w-full flex-col items-start gap-5 [&_:is(button,input)]:scroll-mt-[calc(34svh+7rem)] [&_:is(button,input)]:scroll-mb-6 lg:[&_:is(button,input)]:scroll-mt-24">
        <p className="af-h3 max-w-[28ch] text-[1.5rem] leading-snug lg:text-[2rem]">{text}</p>
        {children}
      </div>
    </li>
  );
}
