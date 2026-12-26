import type { KeyboardEvent, ReactNode, Ref } from "react";
import { usePageFlag } from "@/lib/page-flag";

/** From here the panel sits on the map as glass; below it the map comes first and the panel under it. */
export const STAGE_QUERY = "(min-width: 64rem)";
/** What the site bar and the docked panel cover, so the camera centres on the map left between them
    (`--map-inset` in styles/stage.css). Below the docked width the map has its own place on the page
    and nothing covers it. */
export const STAGE_INSET = {
  docked: { top: 88, left: 416, bottom: 0 },
  stacked: { top: 0, left: 0, bottom: 0 },
} as const;

/**
 * A page that is a map: the whole window, with its panel docked on it. The page flag keeps the
 * site bar on glass, because a map has no clear sky for it to sit on.
 */
export function MapStage({
  header,
  map,
  mapLabelId,
  mapRef,
  details,
  onKeyDown,
  children,
}: {
  /** The page's name and anything that chooses what the map shows. */
  readonly header: ReactNode;
  readonly map: ReactNode;
  /** Heading that names the map's region. */
  readonly mapLabelId: string;
  readonly mapRef?: Ref<HTMLElement>;
  /** Opens beside the map on wide screens and as a sheet on small ones. */
  readonly details?: ReactNode;
  /** Keys that work anywhere on the page's map, panel or details, such as Escape. */
  readonly onKeyDown?: (event: KeyboardEvent) => void;
  /** The panel: everything the map shows, as text. */
  readonly children: ReactNode;
}) {
  usePageFlag("map");
  return (
    <div onKeyDown={onKeyDown} className="af-stage">
      <div aria-hidden="true" className="af-stage-glass af-glass" />
      <div className="af-stage-header">{header}</div>
      <section ref={mapRef} aria-labelledby={mapLabelId} className="af-stage-map">
        {map}
      </section>
      {details}
      <div className="af-stage-body">{children}</div>
    </div>
  );
}
