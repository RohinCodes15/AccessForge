"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import { usePrefersReducedMotion } from "@/components/motion/use-prefers-reduced-motion";
import type { CityScene, SceneCity } from "@/components/scene/city-scene";
import { isInView, queueBuild } from "@/components/scene/use-scene";
import { cityModelUrl, type CityModel } from "@/lib/city-model";
import type { CityOption } from "@/lib/city-search";
import { canDrawWebGl } from "@/lib/webgl";

type Shown = Pick<CityOption, "slug" | "points">;

/**
 * The 3D city behind the headline: real streets and buildings, with the city's own barriers.
 * Decorative, so it is hidden from assistive tech. It is in view first, so it is built before any
 * other scene of the page, and the scene stops whenever it cannot be seen. Reduced motion gets one still
 * picture; browsers without WebGL keep the evening sky. The canvas fills the nearest positioned
 * parent, and the pause button stands where the component is placed.
 */
export function CityBackdrop({ city }: { readonly city: Shown }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sceneRef = useRef<CityScene | null>(null);
  const shownRef = useRef(city);
  const isStill = usePrefersReducedMotion();
  const [state, setState] = useState<"loading" | "moving" | "still">("loading");
  const [isPaused, setIsPaused] = useState(false);
  const [isSeen, setIsSeen] = useState(true);
  const [visit, setVisit] = useState(0);

  // Next keeps a page that was left, hidden, and a canvas whose scene was put away cannot draw
  // again. So every return to the page gets a new canvas.
  useEffect(() => () => setVisit((count) => count + 1), []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !canDrawWebGl()) return;
    const opening = shownRef.current;
    let isCancelled = false;
    const observers: { disconnect: () => void }[] = [];
    const loading = Promise.all([import("@/components/scene/city-scene"), sceneCity(opening)]);
    // A failure is dealt with below, when its turn comes.
    loading.catch(() => {});
    const cancelBuild = queueBuild(canvas, async () => {
      try {
        const [{ createCityScene }, first] = await loading;
        if (isCancelled) return;
        const onSettled = () => setState("still");
        const scene = await createCityScene(canvas, first, { isStill, onSettled });
        // The reader may have left while it was being built.
        if (isCancelled) return scene.dispose();
        sceneRef.current = scene;
        // Someone may have pointed at another city while the first one was loading.
        if (shownRef.current !== opening) raise(sceneRef, shownRef);
        const sizes = new ResizeObserver(() => scene.resize());
        sizes.observe(canvas);
        const views = new IntersectionObserver((entries) => setIsSeen(isInView(entries)));
        views.observe(canvas);
        observers.push(sizes, views);
        setState(isStill ? "still" : "moving");
      } catch (error) {
        // The headline and search do not depend on the picture, so the page carries on without it.
        console.error("The city picture could not be drawn", error);
      }
    });
    return () => {
      isCancelled = true;
      cancelBuild();
      observers.forEach((observer) => observer.disconnect());
      sceneRef.current?.dispose();
      sceneRef.current = null;
      setState("loading");
    };
  }, [isStill, visit]);

  useEffect(() => {
    if (shownRef.current.slug === city.slug) return;
    shownRef.current = city;
    raise(sceneRef, shownRef);
  }, [city]);

  useEffect(() => {
    if (state !== "moving") return;
    const update = () => sceneRef.current?.setPlaying(isSeen && !isPaused && !document.hidden);
    update();
    document.addEventListener("visibilitychange", update);
    return () => document.removeEventListener("visibilitychange", update);
  }, [state, isSeen, isPaused]);

  useEffect(() => {
    if (state !== "moving") return;
    const lean = (event: PointerEvent) => {
      // A finger is on its way to scroll or tap, not looking around.
      if (event.pointerType !== "mouse") return;
      const box = canvasRef.current?.getBoundingClientRect();
      if (!box) return;
      sceneRef.current?.lean(
        ((event.clientX - box.left) / box.width) * 2 - 1,
        ((event.clientY - box.top) / box.height) * 2 - 1,
      );
    };
    const approach = () => {
      const { offsetHeight = 0 } = canvasRef.current ?? {};
      if (offsetHeight) sceneRef.current?.approach(window.scrollY / offsetHeight);
    };
    window.addEventListener("pointermove", lean, { passive: true });
    window.addEventListener("scroll", approach, { passive: true });
    return () => {
      window.removeEventListener("pointermove", lean);
      window.removeEventListener("scroll", approach);
    };
  }, [state]);

  return (
    <>
      <canvas
        key={`${isStill}-${visit}`}
        ref={canvasRef}
        aria-hidden="true"
        data-scene={state}
        className={`pointer-events-none absolute inset-0 -z-20 size-full transition-opacity duration-700 ${
          state === "loading" ? "opacity-0" : "opacity-100"
        }`}
      />
      {state === "moving" ? (
        <button
          type="button"
          onClick={() => setIsPaused((paused) => !paused)}
          className="af-icon-button bg-surface/80"
        >
          <span className="sr-only">
            {isPaused ? "Play city animation" : "Pause city animation"}
          </span>
          <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5 fill-current">
            <path d={isPaused ? "M8 5l11 7-11 7z" : "M7 5h3.5v14H7zM13.5 5H17v14h-3.5z"} />
          </svg>
        </button>
      ) : null}
    </>
  );
}

/** Swaps in the wanted city, unless another one is wanted by the time its model has loaded. */
function raise(sceneRef: RefObject<CityScene | null>, shownRef: RefObject<Shown>): void {
  const wanted = shownRef.current;
  sceneCity(wanted)
    .then((next) => {
      if (shownRef.current === wanted) return sceneRef.current?.show(next);
    })
    .catch((error: unknown) => console.error("The city picture could not be changed", error));
}

const models = new Map<string, Promise<CityModel>>();

/** The city's model and barriers. Each model is fetched once and kept while the page is open. */
async function sceneCity({ slug, points }: Shown): Promise<SceneCity> {
  const model =
    models.get(slug) ??
    fetch(cityModelUrl(slug)).then((response) => {
      if (!response.ok) throw new Error(`The model of ${slug} answered ${response.status}`);
      return response.json() as Promise<CityModel>;
    });
  models.set(slug, model);
  try {
    return { model: await model, barriers: points };
  } catch (error) {
    // A failed download must not stop the next attempt.
    models.delete(slug);
    throw error;
  }
}
