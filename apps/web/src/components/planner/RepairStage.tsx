"use client";

import { useEffect, useState, type ReactNode } from "react";
import type { BlockScene } from "@/components/scene/block-scene";
import { PauseButton, placeInPicture, TurnButtons } from "@/components/scene/SceneControls";
import { useScene } from "@/components/scene/use-scene";
import { useTurning } from "@/components/scene/use-turning";
import { FRAME, type ShownRepair, type Spot, type Trip } from "./intersection";

/** Finds the marker of a place, for the scene to keep over it. */
export const spotKey = ({ x, y }: Spot) => `${x} ${y}`;

const buildBlock = async (
  canvas: HTMLCanvasElement,
  options: {
    readonly box: HTMLElement;
    readonly isStill: boolean;
    readonly onSettled: () => void;
  },
): Promise<BlockScene> => {
  const { createBlockScene } = await import("@/components/scene/block-scene");
  return createBlockScene(canvas, {
    ...options,
    onPlace(spot, dx, dy) {
      const marker = options.box.querySelector<HTMLElement>(`[data-spot="${spotKey(spot)}"]`);
      if (marker) marker.style.transform = `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px)`;
    },
  });
};

/**
 * The intersection as a 3D block that can be turned. `drawing` is a photograph of the same block
 * from the same side. It stands in until the block is ready, and wherever 3D is not available, so
 * one takes the other's place without a jump. `children` are the markers over it.
 */
export function RepairStage({
  repairs,
  isRepaired,
  trip,
  picked,
  drawing,
  children,
}: {
  readonly repairs: readonly ShownRepair[];
  /** Whether the selected repairs are done, or their barriers still stand. */
  readonly isRepaired: boolean;
  readonly trip: Trip;
  /** The place to move in on. */
  readonly picked: Spot | null;
  readonly drawing: ReactNode;
  readonly children: ReactNode;
}) {
  const [isPaused, setIsPaused] = useState(false);
  const show = (scene: BlockScene | null) =>
    scene?.show(
      repairs.map(({ spot, type, isSelected }) => ({
        spot,
        type,
        isRepaired: isSelected && isRepaired,
        isMarked: isSelected,
      })),
      trip,
    );
  const { boxRef, canvasRef, canvasKey, sceneRef, state, isFlat } = useScene({
    build: buildBlock,
    onReady: (scene) => {
      show(scene);
      scene.focus(picked);
      if (isPaused) scene.setAlive(false);
    },
  });
  const turning = useTurning(sceneRef);
  const isReady = state !== "drawing";
  const shown = repairs
    .map(({ id, spot, isSelected }) => [id, spotKey(spot), isSelected].join(" "))
    .join(",");
  useEffect(() => {
    show(sceneRef.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `shown` is the content of `repairs`
  }, [shown, isRepaired, trip]);
  useEffect(() => {
    sceneRef.current?.focus(picked);
  }, [picked, sceneRef]);

  return (
    <div
      ref={boxRef}
      onPointerMove={(event) => {
        if (event.pointerType === "mouse" && state === "moving")
          sceneRef.current?.lean(...placeInPicture(event));
      }}
      onPointerLeave={() => sceneRef.current?.lean(0, 0)}
      className="af-night @container relative overflow-hidden rounded-card"
    >
      {/* A phone does without the outer edges, so that the markers in the middle stay apart. */}
      <div
        className="@container relative @max-sm:-mx-[12.5%]"
        style={{ aspectRatio: FRAME.width / FRAME.height }}
      >
        {/* Not only unseen: the browser would go on painting its repairs as they play. */}
        <div className={isReady ? "hidden transition-[display] transition-discrete delay-700" : ""}>
          {drawing}
        </div>
        <canvas
          key={canvasKey}
          ref={canvasRef}
          aria-hidden="true"
          data-street={state}
          {...turning}
          className={`absolute inset-0 size-full cursor-grab touch-pan-y transition-opacity duration-500 ${
            isReady ? "opacity-100" : "pointer-events-none opacity-0"
          }`}
        />
        {children}
      </div>
      {/* On a phone they get a row of their own, held free for them, so they cover nothing. */}
      {isFlat ? null : (
        <div className="absolute right-3 bottom-3 flex gap-2 @max-sm:static @max-sm:min-h-15 @max-sm:justify-end @max-sm:px-3 @max-sm:pb-3">
          {isReady ? <TurnButtons what="block" sceneRef={sceneRef} /> : null}
          {state === "moving" ? (
            <PauseButton
              what="block"
              isPaused={isPaused}
              onToggle={() => {
                setIsPaused(!isPaused);
                sceneRef.current?.setAlive(isPaused);
              }}
            />
          ) : null}
        </div>
      )}
    </div>
  );
}
