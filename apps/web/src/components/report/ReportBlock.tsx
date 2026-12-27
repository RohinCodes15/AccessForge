"use client";

import { useEffect } from "react";
import { StageCaption, StageImage } from "@/components/barriers/StagePicture";
import type { ReportScene } from "@/components/scene/report-scene";
import { ReplayButton, TurnButtons } from "@/components/scene/SceneControls";
import { useScene } from "@/components/scene/use-scene";
import { useTurning } from "@/components/scene/use-turning";
import type { BarrierType } from "@/lib/barriers";
import type { RepairStage } from "@/lib/repair-stage";

/**
 * The reported kind of barrier as a block of street, at the stage its report has reached. It plays
 * once how it got there, then rests. Give it a key of its own for each `type`.
 */
export function ReportBlock({
  type,
  stage,
}: {
  readonly type: BarrierType;
  readonly stage: RepairStage;
}) {
  const { boxRef, canvasRef, canvasKey, sceneRef, state, isFlat, isStill } = useScene<ReportScene>({
    build: async (canvas, options) => {
      const { createReportScene } = await import("@/components/scene/report-scene");
      return createReportScene(canvas, { ...options, type });
    },
    onReady: (scene) => scene.show(stage),
  });
  const turning = useTurning(sceneRef);
  const isReady = state !== "drawing";
  useEffect(() => {
    sceneRef.current?.show(stage);
  }, [stage, sceneRef]);

  return (
    <figure className="af-night @container overflow-hidden rounded-card">
      <div ref={boxRef} className="relative">
        <div className="relative aspect-[4/3] overflow-hidden">
          {isFlat ? <StageImage stage={stage} /> : null}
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
        </div>
        {/* On a phone they get a row of their own, held free for them, so they cover nothing. */}
        {isFlat ? null : (
          <div className="absolute bottom-3 left-3 flex gap-2 @max-sm:static @max-sm:min-h-15 @max-sm:px-3 @max-sm:pb-3">
            {isReady && !isStill ? (
              <ReplayButton what="story" onClick={() => sceneRef.current?.replay()} />
            ) : null}
            {isReady ? <TurnButtons what="block" sceneRef={sceneRef} /> : null}
          </div>
        )}
      </div>
      <StageCaption stage={stage} />
    </figure>
  );
}
