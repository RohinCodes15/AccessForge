"use client";

import { useMotionValueEvent, type MotionValue } from "motion/react";
import { useState, type ReactNode } from "react";
import type { LabelId } from "@/components/scene/street-scene";
import { PauseButton, TurnButtons } from "@/components/scene/SceneControls";
import { buildStreet, useScene } from "@/components/scene/use-scene";
import { useTurning } from "@/components/scene/use-turning";
import { BlockStoryPlan } from "./BlockStoryPlan";
import { dollars, STORY_BARRIERS } from "./block-story";

const PRICES = STORY_BARRIERS.map(({ id, cost }) => ({ id, text: dollars(cost) }));
/**
 * The story's street corner as a 3D model you can turn and poke. The passages next to it tell the
 * whole story, so the picture is hidden from assistive tech; its controls are ordinary buttons.
 * The flat drawing stands in wherever 3D is not available or would be drawn without a graphics chip.
 */
export function StreetStage({ progress }: { readonly progress: MotionValue<number> }) {
  const [isPaused, setIsPaused] = useState(false);
  const { boxRef, canvasRef, canvasKey, sceneRef, state, isFlat, isStill } = useScene({
    build: buildStreet(),
    onReady: (scene) => {
      scene.setProgress(progress.get());
      if (isPaused) scene.setAlive(false);
    },
  });
  const turning = useTurning(sceneRef);

  useMotionValueEvent(progress, "change", (value) => sceneRef.current?.setProgress(value));

  const togglePause = () => {
    setIsPaused(!isPaused);
    sceneRef.current?.setAlive(isPaused);
  };
  const isReady = state !== "drawing";

  return (
    <div ref={boxRef} className="af-night relative size-full overflow-hidden lg:rounded-panel">
      <div aria-hidden="true" className="absolute inset-0 overflow-hidden">
        {isReady ? null : (
          <div data-stand-in="" className={`size-full ${isFlat ? "" : "opacity-0"}`}>
            <BlockStoryPlan progress={progress} />
          </div>
        )}
        <canvas
          key={canvasKey}
          ref={canvasRef}
          data-street={state}
          {...turning}
          className={`absolute inset-0 size-full cursor-grab touch-pan-y [mask-image:linear-gradient(to_right,transparent,black_16%,black_90%,transparent),linear-gradient(to_bottom,transparent,black_18%,black_84%,transparent)] [mask-repeat:no-repeat] [mask-composite:intersect] transition-opacity duration-500 ${
            isReady ? "opacity-100" : "pointer-events-none opacity-0"
          }`}
        />
        <div className={isReady ? "pointer-events-none absolute inset-0" : "hidden"}>
          <Tag id="home" className="bg-raised/90 text-ink">
            Home
          </Tag>
          <Tag id="library" className="bg-raised/90 text-ink">
            Library
          </Tag>
          {PRICES.map(({ id, text }) => (
            <Tag key={id} id={id} className="bg-ink text-canvas">
              {text}
            </Tag>
          ))}
        </div>
      </div>
      {isReady ? (
        <div className="absolute right-3 bottom-3 flex gap-2 lg:right-5 lg:bottom-5">
          <TurnButtons what="street" sceneRef={sceneRef} />
          {state === "moving" ? (
            <PauseButton what="street" isPaused={isPaused} onToggle={togglePause} />
          ) : null}
          {isStill ? null : (
            <button
              type="button"
              onClick={() => sceneRef.current?.pokeNext()}
              className="af-button-secondary bg-surface/90"
            >
              Surprise me
            </button>
          )}
        </div>
      ) : null}
    </div>
  );
}

function Tag({
  id,
  className,
  children,
}: {
  readonly id: LabelId;
  readonly className: string;
  readonly children: ReactNode;
}) {
  return (
    <span
      data-label={id}
      className={`absolute top-0 left-0 origin-bottom rounded-full px-3 py-1 font-display text-small font-bold whitespace-nowrap opacity-0 transition-opacity duration-200 ${className}`}
    >
      {children}
    </span>
  );
}
