"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { PauseButton } from "@/components/scene/SceneControls";
import type { RideScene } from "@/components/scene/street-ride-scene";
import { useScene } from "@/components/scene/use-scene";
import type { Lane } from "./trip-lane";

/**
 * A trip as the person who makes it sees it: down the street, up to what stops them or to the door.
 * The picture is decorative: the words beside it say the same. `children` stands in where 3D is not
 * available.
 */
export function RidePicture({
  lanes,
  shown = 0,
  replays = 0,
  profileId,
  what = "trip",
  className = "",
  children,
}: {
  /** Used once. Give the picture a new key for another trip. */
  readonly lanes: readonly Lane[];
  /** Which of the lanes is travelled. */
  readonly shown?: number;
  /** Goes up when the trip should start over. */
  readonly replays?: number;
  readonly profileId: string;
  /** Names the ride on its button, where a page has more than one. */
  readonly what?: string;
  readonly className?: string;
  readonly children: ReactNode;
}) {
  const [isPlaying, setIsPlaying] = useState(false);
  const { boxRef, canvasRef, canvasKey, sceneRef, state, isFlat, isStill } = useScene<RideScene>({
    build: async (canvas, { isStill, onSettled }) => {
      const { createRideScene } = await import("@/components/scene/street-ride-scene");
      return createRideScene(canvas, {
        lanes,
        profileId,
        isStill,
        onSettled,
        onPlay: setIsPlaying,
      });
    },
    onReady: (scene) => scene.ride(shown, false),
  });
  const replayed = useRef(replays);
  useEffect(() => {
    const isAgain = replays !== replayed.current;
    replayed.current = replays;
    sceneRef.current?.ride(shown, !isAgain);
  }, [shown, replays, sceneRef]);
  const isDrawn = state !== "drawing";
  return (
    <div ref={boxRef} className={`af-night relative isolate overflow-hidden ${className}`}>
      <div
        data-stand-in=""
        className={`absolute inset-0 transition-opacity duration-500 ${isFlat ? "" : "opacity-0"}`}
        aria-hidden="true"
        inert
      >
        {children}
      </div>
      <canvas
        key={canvasKey}
        ref={canvasRef}
        aria-hidden="true"
        data-street={state}
        className={`af-sky absolute inset-0 size-full [--horizon:46%] transition-opacity duration-700 ${isDrawn ? "" : "opacity-0"}`}
      />
      {isDrawn && !isStill ? (
        <div className="absolute right-4 bottom-4">
          <PauseButton
            what={what}
            isPaused={!isPlaying}
            onToggle={() => sceneRef.current?.setPlaying(!isPlaying)}
          />
        </div>
      ) : null}
    </div>
  );
}
