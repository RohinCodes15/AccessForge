"use client";

import { RotateCcw } from "lucide-react";
import { useEffect, useState } from "react";
import { SceneCanvas } from "@/components/scene/SceneCanvas";
import { useScene } from "@/components/scene/use-scene";

// The planner's idea as a story on a 3D street: a wheelchair user's trip to Washington Hospital
// stops at a curb with no ramp, the planner ranks that repair first, and the crew opens the way.
// The reader plays it: each button is the next thing that happens, and any part can be played
// again, in any order.

const STORY = [
  {
    title: "A short trip",
    text: "A resident who uses a wheelchair has an appointment at Washington Hospital, just across the street.",
    next: "Start the trip",
  },
  {
    title: "The curb stops it",
    text: "At the corner the curb has no ramp. The trip ends here, and the next way around is far longer.",
    next: "Find the best repair",
  },
  {
    title: "One repair, ranked first",
    text: "The repair planner looks across the whole network and ranks this ramp first: one fix reopens many trips.",
    next: "Build the ramp",
  },
  {
    title: "The way is open",
    text: "With ramps at both curbs, the modeled route to the hospital is open.",
    next: "Play it again",
  },
] as const;

const buildStory = async (
  canvas: HTMLCanvasElement,
  { isStill, onSettled }: { readonly isStill: boolean; readonly onSettled: () => void },
) => {
  const { createSideScene } = await import("@/components/scene/side-scene");
  return createSideScene(canvas, { kind: "story", isStill, onSettled });
};

export function AccessStory() {
  const [step, setStep] = useState(0);
  const { boxRef, canvasRef, canvasKey, sceneRef, state, isFlat } = useScene({
    build: buildStory,
    onReady: (scene) => scene.setStory(step),
  });
  useEffect(() => sceneRef.current?.setStory(step), [sceneRef, step]);

  const isLast = step === STORY.length - 1;
  return (
    <div className="af-card grid overflow-hidden rounded-panel lg:grid-cols-[minmax(0,1fr)_25rem]">
      <figure
        ref={boxRef}
        className="af-night af-dusk-street relative isolate aspect-[3/2] overflow-hidden lg:aspect-auto"
      >
        {/* The same street as a picture, wherever 3D is not available. */}
        <svg
          aria-hidden="true"
          data-stand-in=""
          viewBox="0 0 960 720"
          preserveAspectRatio="xMidYMid slice"
          className={`absolute inset-0 size-full transition-opacity duration-700 ${
            isFlat ? "" : "opacity-0"
          }`}
        >
          <image href={`/pictures/story-${step + 1}.webp`} width={960} height={720} />
        </svg>
        <SceneCanvas
          key={canvasKey}
          ref={canvasRef}
          sceneRef={sceneRef}
          state={state}
          onLean={(x, y) => sceneRef.current?.lean(x, y)}
          className="absolute inset-0 size-full"
        />
        <figcaption className="pointer-events-none absolute bottom-3 left-3 rounded-full bg-well/90 px-3 py-1 text-caption text-muted">
          An illustrative story, not a real report.
        </figcaption>
      </figure>
      <div className="flex flex-col justify-between gap-6 p-5 sm:p-7">
        <ol className="space-y-1">
          {STORY.map(({ title, text }, index) => {
            const isCurrent = index === step;
            return (
              <li
                key={title}
                aria-current={isCurrent ? "step" : undefined}
                data-selected={isCurrent || undefined}
                className="af-row px-4 py-3 -outline-offset-2 has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-focus"
              >
                <h3 className={`af-h3 ${isCurrent ? "text-primary" : ""}`}>
                  <button
                    type="button"
                    onClick={() => setStep(index)}
                    className="cursor-pointer text-left outline-none after:absolute after:inset-0"
                  >
                    {title}
                  </button>
                </h3>
                <p className={`mt-1 text-small ${isCurrent ? "text-ink" : "text-muted"}`}>{text}</p>
              </li>
            );
          })}
        </ol>
        <button
          type="button"
          onClick={() => setStep(isLast ? 0 : step + 1)}
          className={isLast ? "af-button-secondary" : "af-button-primary"}
        >
          {isLast ? <RotateCcw aria-hidden="true" className="size-4.5" /> : null}
          {STORY[step]?.next}
        </button>
      </div>
    </div>
  );
}
