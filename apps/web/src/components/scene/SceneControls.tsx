import type { MouseEvent, ReactNode, RefObject } from "react";

/** Where a pointer is in the picture, each way from -1 to 1. */
export function placeInPicture({
  clientX,
  clientY,
  currentTarget,
}: MouseEvent<HTMLElement>): readonly [x: number, y: number] {
  const { left, top, width, height } = currentTarget.getBoundingClientRect();
  return [((clientX - left) / width) * 2 - 1, 1 - ((clientY - top) / height) * 2];
}

/** A round button over a 3D scene. The icon is drawn in a 24 by 24 frame. */
export function SceneButton({
  label,
  onClick,
  children,
}: {
  readonly label: string;
  readonly onClick: () => void;
  readonly children: ReactNode;
}) {
  return (
    <button type="button" onClick={onClick} className="af-icon-button bg-surface/80">
      <span className="sr-only">{label}</span>
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        className="size-5 fill-none stroke-current stroke-2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {children}
      </svg>
    </button>
  );
}

const TURN_STEP = 0.31;

/** Does by button what a drag does. */
export function TurnButtons({
  what,
  sceneRef,
}: {
  readonly what: string;
  readonly sceneRef: RefObject<{
    readonly swing: (angle: number, elevation: number) => void;
  } | null>;
}) {
  return (
    <>
      <SceneButton
        label={`Turn the ${what} left`}
        onClick={() => sceneRef.current?.swing(-TURN_STEP, 0)}
      >
        <path d="M14.5 5.5L8 12l6.5 6.5" />
      </SceneButton>
      <SceneButton
        label={`Turn the ${what} right`}
        onClick={() => sceneRef.current?.swing(TURN_STEP, 0)}
      >
        <path d="M9.5 5.5L16 12l-6.5 6.5" />
      </SceneButton>
    </>
  );
}

/** Shows once more what plays only once. */
export function ReplayButton({
  what,
  onClick,
}: {
  readonly what: string;
  readonly onClick: () => void;
}) {
  return (
    <SceneButton label={`Play the ${what} again`} onClick={onClick}>
      <path d="M4.5 4.5v5h5M5 9.5a8 8 0 1 1-1 5" />
    </SceneButton>
  );
}

/** Stops and starts whatever moves by itself. */
export function PauseButton({
  what,
  isPaused,
  onToggle,
}: {
  readonly what: string;
  readonly isPaused: boolean;
  readonly onToggle: () => void;
}) {
  return (
    <SceneButton label={`${isPaused ? "Play" : "Pause"} the ${what}`} onClick={onToggle}>
      <path d={isPaused ? "M8 5.5v13l10-6.5z" : "M9 6v12M15 6v12"} />
    </SceneButton>
  );
}
