"use client";

import { useEffect, useMemo, useRef } from "react";
import type { HouseScene } from "@/components/scene/house-scene";
import { SceneCanvas } from "@/components/scene/SceneCanvas";
import { ReplayButton } from "@/components/scene/SceneControls";
import { useScene } from "@/components/scene/use-scene";
import { HEADER_STAGE } from "@/components/ui/PageStreet";
import { useSummary } from "./PilotSummary";
import { groupCounts } from "./report-groups";
import { occupantsOf, windowsCaption } from "./report-windows";
import { ReportWindows } from "./ReportWindows";

/** How far the view leans as the pointer crosses the picture, in radians. */
const LEAN = { across: 0.3, down: 0.12 } as const;

/**
 * The apartment house beside the pilot page's title. Every report lights a window of it. The house
 * is decorative: the lists below have the same numbers. A flat one stands in where 3D is not
 * available.
 */
export function ReportHouse() {
  const { summary } = useSummary();
  const occupants = useMemo(
    () => (summary ? occupantsOf(groupCounts(summary), summary.total) : []),
    [summary],
  );
  const caption = summary ? windowsCaption(summary.total) : null;
  const { boxRef, canvasRef, canvasKey, sceneRef, state, isFlat, isStill } = useScene<HouseScene>({
    build: async (canvas, options) => {
      const { createHouseScene } = await import("@/components/scene/house-scene");
      return createHouseScene(canvas, options);
    },
    onReady: (scene) => {
      if (occupants.length) scene.show(occupants);
    },
  });
  useEffect(() => {
    if (occupants.length) sceneRef.current?.show(occupants);
  }, [occupants, sceneRef]);
  const lean = useRef<readonly [number, number]>([0, 0]);

  const leanTo = (x: number, y: number) => {
    const [fromX, fromY] = lean.current;
    lean.current = [x, y];
    sceneRef.current?.swing((x - fromX) * LEAN.across, (fromY - y) * LEAN.down);
  };
  return (
    <>
      <div ref={boxRef} className={HEADER_STAGE}>
        {isFlat ? (
          <div data-stand-in="" className="absolute inset-0 px-6 pt-4 pb-14 lg:pt-24">
            <ReportWindows occupants={occupants} />
          </div>
        ) : null}
        <SceneCanvas
          key={canvasKey}
          ref={canvasRef}
          sceneRef={sceneRef}
          state={state}
          onLean={leanTo}
          className="af-page-street absolute inset-0 size-full"
        />
        {caption ? (
          <p className="af-rise absolute bottom-7 left-16 rounded-full bg-surface/85 px-4 py-2 text-small font-semibold max-lg:hidden">
            {caption}
          </p>
        ) : null}
        {state === "moving" && !isStill ? (
          <div className="absolute right-4 bottom-4 sm:right-8 sm:bottom-6">
            <ReplayButton what="evening" onClick={() => sceneRef.current?.replay()} />
          </div>
        ) : null}
      </div>
      {/* On a small screen it would cover the street. Its line is held free, so nothing moves. */}
      <p className="af-page mt-3 min-h-6 text-small text-muted lg:hidden">{caption}</p>
    </>
  );
}
