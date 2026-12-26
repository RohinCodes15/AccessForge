"use client";

import { useRef, useState, type ReactNode } from "react";
import { SceneCanvas } from "@/components/scene/SceneCanvas";
import { PauseButton } from "@/components/scene/SceneControls";
import { STREET_VIEWS, type StreetViewName } from "@/components/scene/street-views";
import { buildStreet, useScene } from "@/components/scene/use-scene";

/** How far the view leans as the pointer crosses the picture, in radians. */
const LEAN = { across: 0.34, down: 0.12 } as const;

/**
 * The 3D street corner beside a page's title, looking at what the page is about. It leans with
 * the pointer and answers a click. Decorative: `children`, the city's skyline, stand in for it
 * wherever 3D is not available. Until it has loaded there is only the evening sky.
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
    <div
      ref={boxRef}
      className="relative h-64 sm:h-80 lg:absolute lg:inset-0 lg:h-auto print:hidden"
    >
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
        className="af-page-street absolute inset-y-0 right-0 h-full w-full lg:w-[66%]"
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
