import { Fragment } from "react";
import { Traveler } from "@/components/ui/Traveler";

/**
 * The way on, once a step is done: the one lit button of the step. Rings run out from it and
 * someone rolls up its little road, again with every new `turn`, for a reader who keeps going with
 * what is already done. Where all steps stand side by side there is nowhere to go.
 */
export function NextStep({
  title,
  turn,
  onPress,
}: {
  readonly title: string;
  readonly turn: number;
  readonly onPress: () => void;
}) {
  return (
    <button
      type="button"
      data-lit=""
      onClick={onPress}
      className="af-button-primary af-next hidden shrink-0 max-lg:px-5 pinned:inline-flex lg:min-h-14 lg:pr-2.5 lg:text-lead"
    >
      Next: {title}
      {/* The button itself stays, and with it the keyboard focus. */}
      <Fragment key={turn}>
        <span aria-hidden="true" className="af-beckon" />
        <span
          aria-hidden="true"
          className="relative z-10 hidden h-9 w-20 overflow-hidden rounded-full bg-abyss lg:block"
        >
          <span className="absolute inset-x-0 bottom-1.5 h-0.5 bg-[repeating-linear-gradient(90deg,var(--color-lamp)_0_8px,transparent_8px_14px)]" />
          <span className="af-roll-up absolute inset-0 grid place-items-center">
            <Traveler profileId="wheelchair" className="h-8" />
          </span>
        </span>
      </Fragment>
    </button>
  );
}
