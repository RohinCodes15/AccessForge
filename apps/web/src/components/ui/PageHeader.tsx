import { ViewTransition, type ReactNode } from "react";
import { KineticTitle } from "./KineticTitle";
import { Skyline, type SkylineCity } from "./Skyline";

/**
 * A page's opening: its name in the evening sky over the city's own roofs. The title morphs from
 * one page to the next. Server only, because of the skyline.
 */
export function PageHeader({
  title,
  city = "fremont",
  transitionName = "page-title",
  aside,
  children,
}: {
  readonly title: string;
  readonly city?: SkylineCity;
  /** Names the title for page transitions, so it morphs from the element with the same name. */
  readonly transitionName?: string;
  /** Shown beside the title on wide screens: a status, a picture or the page's main action. */
  readonly aside?: ReactNode;
  readonly children?: ReactNode;
}) {
  return (
    <header className="af-dusk relative isolate overflow-hidden print:bg-none">
      <Skyline city={city} className="absolute inset-x-0 bottom-0 -z-10 h-28 w-full sm:h-36" />
      <div className="af-page flex flex-wrap items-end justify-between gap-x-12 gap-y-8 pt-32 pb-36 sm:pt-40 sm:pb-44 print:py-4">
        <div className="max-w-3xl min-w-0">
          <ViewTransition name={transitionName} share="af-morph" default="none">
            <h1 className="af-display text-title">
              <KineticTitle text={title} />
            </h1>
          </ViewTransition>
          {children ? (
            <div className="af-rise mt-5 max-w-[62ch] text-lead text-muted">{children}</div>
          ) : null}
        </div>
        {aside ? <div className="af-rise shrink-0">{aside}</div> : null}
      </div>
    </header>
  );
}
