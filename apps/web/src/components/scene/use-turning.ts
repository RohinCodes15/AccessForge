import { useRef, type PointerEvent, type RefObject } from "react";
import { placeInPicture } from "./SceneControls";

/** Dragging right across the whole picture swings the view by this much, in radians. */
const SWING_ACROSS = 2.2;
const SWING_DOWN = 1.1;
/** A press that moves less than this is a click. */
const CLICK_PX = 6;

type Turning = {
  readonly swing: (angle: number, elevation: number) => void;
  readonly point: (x: number, y: number) => boolean;
  readonly leave: () => void;
  readonly poke: (x: number, y: number) => void;
};

/** What a canvas needs so that a drag turns its scene and a click pokes what is there. */
export function useTurning(sceneRef: RefObject<Turning | null>) {
  const press = useRef<{ x: number; y: number; moved: number } | null>(null);
  return {
    onPointerDown(event: PointerEvent<HTMLCanvasElement>) {
      press.current = { x: event.clientX, y: event.clientY, moved: 0 };
      event.currentTarget.setPointerCapture(event.pointerId);
    },
    onPointerMove(event: PointerEvent<HTMLCanvasElement>) {
      const scene = sceneRef.current;
      const held = press.current;
      if (!scene) return;
      if (!held) {
        const isOnSomething = scene.point(...placeInPicture(event));
        event.currentTarget.style.cursor = isOnSomething ? "pointer" : "grab";
        return;
      }
      const [dx, dy] = [event.clientX - held.x, event.clientY - held.y];
      const moved = held.moved + Math.abs(dx) + Math.abs(dy);
      press.current = { x: event.clientX, y: event.clientY, moved };
      if (moved < CLICK_PX) return;
      event.currentTarget.style.cursor = "grabbing";
      const { width, height } = event.currentTarget.getBoundingClientRect();
      scene.swing((-dx / width) * SWING_ACROSS, (dy / height) * SWING_DOWN);
    },
    onPointerUp(event: PointerEvent<HTMLCanvasElement>) {
      if (press.current && press.current.moved < CLICK_PX)
        sceneRef.current?.poke(...placeInPicture(event));
      press.current = null;
      event.currentTarget.style.cursor = "grab";
    },
    onPointerCancel: () => void (press.current = null),
    onPointerLeave: () => sceneRef.current?.leave(),
  };
}
