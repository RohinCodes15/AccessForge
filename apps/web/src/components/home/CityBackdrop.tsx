"use client";

import { useEffect, useRef, useState } from "react";
import { usePrefersReducedMotion } from "@/components/motion/use-prefers-reduced-motion";
import type { CityScene } from "./city-scene";

/**
 * The 3D city behind the headline. Decorative, so it is hidden from assistive tech. The drawing
 * code loads only once the page itself is ready, and the scene stops whenever it cannot be seen.
 * Reduced motion gets one still picture; browsers without WebGL keep the plain yellow field.
 */
export function CityBackdrop() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sceneRef = useRef<CityScene | null>(null);
  const isStill = usePrefersReducedMotion();
  const [state, setState] = useState<"loading" | "moving" | "still">("loading");
  const [isPaused, setIsPaused] = useState(false);
  const [isSeen, setIsSeen] = useState(true);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !canDrawWebGl()) return;
    let isCancelled = false;
    const observers: { disconnect: () => void }[] = [];
    const cancelIdle = whenIdle(() => {
      import("./city-scene")
        .then(({ createCityScene }) => {
          if (isCancelled) return;
          const scene = createCityScene(canvas, { isStill, onSettled: () => setState("still") });
          sceneRef.current = scene;
          const sizes = new ResizeObserver(() => scene.resize());
          sizes.observe(canvas);
          const views = new IntersectionObserver(([entry]) =>
            setIsSeen(entry?.isIntersecting ?? true),
          );
          views.observe(canvas);
          observers.push(sizes, views);
          setState(isStill ? "still" : "moving");
        })
        // The headline and search do not depend on the picture, so the page carries on without it.
        .catch((error: unknown) => console.error("The city picture could not be drawn", error));
    });
    return () => {
      isCancelled = true;
      cancelIdle();
      observers.forEach((observer) => observer.disconnect());
      sceneRef.current?.dispose();
      sceneRef.current = null;
    };
  }, [isStill]);

  useEffect(() => {
    if (state !== "moving") return;
    const update = () => sceneRef.current?.setPlaying(isSeen && !isPaused && !document.hidden);
    update();
    document.addEventListener("visibilitychange", update);
    return () => document.removeEventListener("visibilitychange", update);
  }, [state, isSeen, isPaused]);

  useEffect(() => {
    if (state !== "moving") return;
    const lean = (event: PointerEvent) =>
      sceneRef.current?.lean(
        (event.clientX / window.innerWidth) * 2 - 1,
        (event.clientY / window.innerHeight) * 2 - 1,
      );
    window.addEventListener("pointermove", lean, { passive: true });
    return () => window.removeEventListener("pointermove", lean);
  }, [state]);

  return (
    <>
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        data-scene={state}
        className={`pointer-events-none absolute inset-0 size-full transition-opacity duration-500 ${
          state === "loading" ? "opacity-0" : "opacity-100"
        }`}
      />
      {state === "moving" ? (
        <button
          type="button"
          onClick={() => setIsPaused((paused) => !paused)}
          className="absolute top-3 right-3 z-10 inline-flex size-11 items-center justify-center rounded-lg bg-ink text-marker hover:bg-accent-hover sm:top-5 sm:right-5"
        >
          <span className="sr-only">
            {isPaused ? "Play city animation" : "Pause city animation"}
          </span>
          <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5 fill-current">
            <path d={isPaused ? "M7 4l13 8-13 8z" : "M6 4h4v16H6zM14 4h4v16h-4z"} />
          </svg>
        </button>
      ) : null}
    </>
  );
}

function canDrawWebGl(): boolean {
  try {
    return Boolean(document.createElement("canvas").getContext("webgl2"));
  } catch {
    return false;
  }
}

/** Runs once the browser has nothing more urgent to do. Safari has no requestIdleCallback. */
function whenIdle(run: () => void): () => void {
  if (typeof window.requestIdleCallback === "function") {
    const id = window.requestIdleCallback(run, { timeout: 1500 });
    return () => window.cancelIdleCallback(id);
  }
  const id = window.setTimeout(run, 200);
  return () => window.clearTimeout(id);
}
