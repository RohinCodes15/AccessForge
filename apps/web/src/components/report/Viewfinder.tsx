import type { ComponentProps, ReactNode } from "react";
import { BARRIER_TYPES, type BarrierType } from "@/lib/barriers";
import { BarrierView } from "./BarrierView";

const CORNERS = [
  "top-5 left-5 rounded-tl-2xl border-t-4 border-l-4 [--x:1] [--y:1]",
  "top-5 right-5 rounded-tr-2xl border-t-4 border-r-4 [--x:-1] [--y:1]",
  "bottom-5 left-5 rounded-bl-2xl border-b-4 border-l-4 [--x:1] [--y:-1]",
  "right-5 bottom-5 rounded-br-2xl border-r-4 border-b-4 [--x:-1] [--y:-1]",
] as const;

type ViewfinderProps = ComponentProps<"div"> & {
  /** What the camera points at while there is no photo. */
  readonly aim: BarrierType | null;
  /** The brackets close in on something that is about to happen. */
  readonly isClosing: boolean;
  /** The photo, over the street. */
  readonly photo: ReactNode;
};

/**
 * A camera's view of the street. Without a photo it swings to the kind of barrier being pointed
 * at or chosen in the form. Decorative: every control and message in it is also plain text.
 */
export function Viewfinder({
  aim,
  isClosing,
  photo,
  className = "",
  children,
  ...props
}: ViewfinderProps) {
  const index = aim ? BARRIER_TYPES.indexOf(aim) : 0;
  return (
    <div
      data-closing={isClosing || undefined}
      className={`relative isolate overflow-hidden rounded-panel bg-abyss shadow-lift ring-1 ring-ink/12 ${className}`}
      {...props}
    >
      <div
        data-film=""
        className="flex h-full transition-transform duration-700 ease-out-long"
        style={{ transform: `translateX(${-index * 100}%)` }}
      >
        {BARRIER_TYPES.map((type) => (
          <BarrierView
            key={type}
            type={type}
            isFocused={type === aim && !photo}
            className="size-full shrink-0"
          />
        ))}
      </div>
      {photo}
      {CORNERS.map((corner) => (
        <span key={corner} aria-hidden="true" className={`af-corner ${corner}`} />
      ))}
      {children}
    </div>
  );
}
