import type { MouseEvent, ReactNode } from "react";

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
