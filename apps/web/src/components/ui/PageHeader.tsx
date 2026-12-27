import { ViewTransition, type ReactNode } from "react";
import type { StreetViewName } from "@/components/scene/street-views";
import { KineticTitle } from "./KineticTitle";
import { PageStreet } from "./PageStreet";
import { Skyline, type SkylineCity } from "./Skyline";

/**
 * A page's opening: its name on paper, beside a dark stage with the part of the street it is about.
 * The title morphs from one page to the next. Server only, because of the skyline.
 */
export function PageHeader({
  title,
  view,
  stage,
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
} & (
  | {
      /** What the 3D street beside the title looks at. */
      readonly view: StreetViewName;
      readonly stage?: undefined;
    }
  | {
      /** A picture of the page's own, instead of the street. */
      readonly stage: ReactNode;
      readonly view?: undefined;
    }
)) {
  return (
    <header className="relative isolate overflow-hidden">
      <div className="af-page pointer-events-none relative z-10 flex flex-wrap items-end justify-between gap-x-12 gap-y-8 pt-28 sm:pt-32 lg:min-h-[34rem] lg:content-center lg:items-center lg:pt-28 lg:pb-16 print:min-h-0 print:py-4">
        <div className="max-w-3xl min-w-0 lg:max-w-[40%]">
          <ViewTransition name={transitionName} share="af-morph" default="none">
            <h1 className="af-display text-title">
              <KineticTitle text={title} />
            </h1>
          </ViewTransition>
          {children ? (
            <div className="af-rise mt-5 max-w-[62ch] text-lead text-muted">{children}</div>
          ) : null}
        </div>
        {aside ? <div className="af-rise pointer-events-auto shrink-0">{aside}</div> : null}
      </div>
      {view ? (
        <PageStreet view={view}>
          <Skyline
            city={city}
            className="absolute right-0 bottom-0 h-28 w-full sm:h-36 lg:bottom-[22%]"
          />
        </PageStreet>
      ) : (
        stage
      )}
    </header>
  );
}
