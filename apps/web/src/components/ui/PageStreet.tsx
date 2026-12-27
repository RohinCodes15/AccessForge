"use client";

import { useRef, useState, type ReactNode } from "react";
import { SceneCanvas } from "@/components/scene/SceneCanvas";
import { PauseButton } from "@/components/scene/SceneControls";
import { STREET_VIEWS, type StreetViewName } from "@/components/scene/street-views";
import { buildStreet, useScene } from "@/components/scene/use-scene";

/** How far the view leans as the pointer crosses the picture, in radians. */
const LEAN = { across: 0.34, down: 0.12 } as const;

/** Where the 3D picture beside a page's title stands. */
export const HEADER_STAGE =
  "af-night af-dusk-street relative mt-8 h-64 overflow-hidden sm:h-80 lg:absolute lg:inset-y-0 lg:right-0 lg:left-[46%] lg:mt-0 lg:h-auto lg:rounded-bl-[4.5rem] print:hidden";

/**
 * The 3D street corner beside a page's title, looking at what the page is about. It leans with
 * the pointer and answers a click. Decorative: `children`, the city's skyline, stand in for it
 * wherever 3D is not available. Until it has loaded there is only the evening sky.
 * It stands on a stage of its own with a clear edge: a night scene faded into paper turns grey.
 */
export function PageStreet({
  view,
  children,
}: {
  readonly view: StreetViewName;
  readonly children: ReactNode;
}) {
  const [isPaused, setIsPaused] = useState(false);
  const { boxRef, canvasRef, canvasKey, sceneRef, state, isFlat } = useScene({
    build: buildStreet(STREET_VIEWS[view]),
    onReady: (scene) => {
      if (isPaused) scene.setAlive(false);
    },
  });
  const lean = useRef<readonly [number, number]>([0, 0]);

  const leanTo = (x: number, y: number) => {
    const [fromX, fromY] = lean.current;
    lean.current = [x, y];
    sceneRef.current?.swing((x - fromX) * LEAN.across, (fromY - y) * LEAN.down);
  };
  return (
    <div ref={boxRef} className={HEADER_STAGE}>
      <div
        aria-hidden="true"
        data-stand-in=""
        className={`transition-opacity duration-700 ${isFlat ? "" : "opacity-0"}`}
      >
        {children}
      </div>
      <SceneCanvas
        key={canvasKey}
        ref={canvasRef}
        sceneRef={sceneRef}
        state={state}
        onLean={leanTo}
        className="af-page-street absolute inset-0 size-full"
      />
      {state === "moving" ? (
        <div className="absolute right-4 bottom-4 flex gap-2 sm:right-8 sm:bottom-6">
          <PauseButton
            what="street"
            isPaused={isPaused}
            onToggle={() => {
              setIsPaused(!isPaused);
              sceneRef.current?.setAlive(isPaused);
            }}
          />
          <button
            type="button"
            onClick={() => sceneRef.current?.pokeNext()}
            className="af-button-secondary bg-surface/90"
          >
            Surprise me
          </button>
        </div>
      ) : null}
    </div>
  );
}
