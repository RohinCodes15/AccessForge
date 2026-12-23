"use client";

import { RotateCcw } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { usePrefersReducedMotion } from "@/components/motion/use-prefers-reduced-motion";
import { Skeleton } from "@/components/ui/Skeleton";
import { seededRandom } from "@/lib/random";
import type { ParticleScene } from "./particle-scene";
import { drawBlockedScene, drawOpenScene, drawRepairScene, drawTripScene } from "./story-pictures";

// The planner's idea as a story told in particles: a wheelchair user's trip to Washington Hospital
// stops at a curb with no ramp, the planner picks that repair, and the trip opens. The reader plays
// it: each button is the next thing that happens, and any part can be played again.

/** Nothing loads, and nothing shimmers, until the story is near the screen. */
type SceneStatus = "far" | "loading" | "ready" | "error";

// Fixed so the globe's spin and the particles' drift are the same on every visit.
const PARTICLE_SEED = 20_260_418;
/** How far ahead of the reader the 3D library starts to load. */
const LOAD_AHEAD = "600px";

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

export function AccessStory() {
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sceneRef = useRef<ParticleScene | null>(null);
  // The picture the particles form, and the one the reader last asked for.
  const shownRef = useRef(0);
  const wantedRef = useRef(0);
  const isPlayingRef = useRef(false);
  const isStatic = usePrefersReducedMotion();
  const [status, setStatus] = useState<SceneStatus>("far");
  const [step, setStep] = useState(0);

  useEffect(() => {
    const stage = stageRef.current;
    const canvas = canvasRef.current;
    if (!stage || !canvas) return;
    const controller = new AbortController();

    async function start(stageElement: HTMLElement, canvasElement: HTMLCanvasElement) {
      const pictures = [drawTripScene(), drawBlockedScene(), drawRepairScene(), drawOpenScene()];
      // three.js is loaded only here, so other pages and the planner's first paint skip it.
      const { startParticleScene } = await import("./particle-scene");
      if (controller.signal.aborted) return;
      const scene = await startParticleScene({
        canvas: canvasElement,
        stage: stageElement,
        pictures,
        isStatic,
        seed: seededRandom(PARTICLE_SEED),
      });
      if (controller.signal.aborted) {
        scene.dispose();
        return;
      }
      sceneRef.current = scene;
      shownRef.current = 0;
      setStatus("ready");
      // A part chosen while the scene was loading.
      void playWanted();
    }

    const approach = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return;
        approach.disconnect();
        setStatus("loading");
        start(stage, canvas).catch((error: unknown) => {
          console.error("Access story scene failed to start", error);
          if (!controller.signal.aborted) setStatus("error");
        });
      },
      { rootMargin: LOAD_AHEAD },
    );
    approach.observe(stage);
    return () => {
      controller.abort();
      approach.disconnect();
      sceneRef.current?.dispose();
      sceneRef.current = null;
    };
  }, [isStatic]);

  /** Plays one part after the other; of several quick choices only the last one is played. */
  async function playWanted() {
    if (isPlayingRef.current) return;
    isPlayingRef.current = true;
    try {
      while (sceneRef.current && shownRef.current !== wantedRef.current) {
        shownRef.current = wantedRef.current;
        await sceneRef.current.goTo(shownRef.current);
      }
    } catch (error) {
      console.error("Access story scene failed to move", error);
    } finally {
      isPlayingRef.current = false;
    }
  }

  function goTo(next: number) {
    setStep(next);
    wantedRef.current = next;
    void playWanted();
  }

  const isLast = step === STORY.length - 1;
  return (
    <div className="af-card grid overflow-hidden rounded-panel lg:grid-cols-[minmax(0,1fr)_25rem]">
      <figure className="relative bg-abyss">
        <div ref={stageRef} className="relative aspect-[3/2] w-full overflow-hidden lg:h-full">
          <canvas ref={canvasRef} aria-hidden="true" className="block size-full" />
          {status === "loading" ? (
            <Skeleton label="Loading the story…" className="absolute inset-0" />
          ) : null}
          {status === "error" ? (
            <p
              role="status"
              className="absolute inset-0 grid place-items-center p-8 text-center text-muted"
            >
              This browser cannot show the animated story. The text tells the same story.
            </p>
          ) : null}
        </div>
        <figcaption className="absolute bottom-3 left-5 text-caption text-muted">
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
                className="af-row px-4 py-3 -outline-offset-2 has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-accent"
              >
                <h3 className={`af-h3 ${isCurrent ? "text-accent" : ""}`}>
                  <button
                    type="button"
                    onClick={() => goTo(index)}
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
          onClick={() => goTo(isLast ? 0 : step + 1)}
          className={isLast ? "af-button-secondary" : "af-button-primary"}
        >
          {isLast ? <RotateCcw aria-hidden="true" className="size-4.5" /> : null}
          {STORY[step]?.next}
        </button>
      </div>
    </div>
  );
}
