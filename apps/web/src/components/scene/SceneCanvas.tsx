import type { PointerEvent, RefObject } from "react";
import { placeInPicture } from "./SceneControls";

type Answering = {
  readonly point: (x: number, y: number) => boolean;
  readonly leave: () => void;
  readonly poke: (x: number, y: number) => void;
};

/**
 * The canvas of a 3D scene that leans with the mouse and answers a click. Decorative, so it is
 * hidden from assistive tech. Give it a new key whenever the scene has to be built again.
 */
export function SceneCanvas({
  ref,
  sceneRef,
  state,
  onLean,
  className,
}: {
  readonly ref: RefObject<HTMLCanvasElement | null>;
  readonly sceneRef: RefObject<Answering | null>;
  readonly state: "drawing" | "moving" | "still";
  /** Where the mouse is, each way from -1 to 1, and 0, 0 once it has left. */
  readonly onLean: (x: number, y: number) => void;
  readonly className: string;
}) {
  const onPointerMove = (event: PointerEvent<HTMLCanvasElement>) => {
    // A finger is on its way to scroll or tap, not looking around. A still scene stays still: for
    // people who ask for less motion, and on computers too slow to move it.
    if (event.pointerType !== "mouse" || state !== "moving") return;
    const place = placeInPicture(event);
    onLean(...place);
    event.currentTarget.style.cursor = sceneRef.current?.point(...place) ? "pointer" : "";
  };
  return (
    <canvas
      ref={ref}
      aria-hidden="true"
      data-street={state}
      onPointerMove={onPointerMove}
      onPointerLeave={() => {
        onLean(0, 0);
        sceneRef.current?.leave();
      }}
      onClick={(event) => sceneRef.current?.poke(...placeInPicture(event))}
      className={`touch-pan-y transition-opacity duration-700 ${
        state === "drawing" ? "pointer-events-none opacity-0" : "opacity-100"
      } ${className}`}
    />
  );
}
