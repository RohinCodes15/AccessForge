import type { DestinationTypeId } from "@/components/barriers/place-types";
import type { BarrierSource, BarrierType, VerificationState } from "@/lib/barriers";
import {
  BARRIER_DRAWINGS,
  PAGE_DRAWINGS,
  PICTURE_SIZE,
  PLACE_DRAWINGS,
  SOURCE_DRAWINGS,
  STATUS_DRAWINGS,
  type Drawing,
} from "@/lib/drawings";

type Sized = { readonly className?: string };

/** One of the site's own symbols. Decorative: always put a text label beside it. */
export function Icon({ drawing, className = "size-5" }: Sized & { readonly drawing: Drawing }) {
  if ("picture" in drawing)
    return (
      // eslint-disable-next-line @next/next/no-img-element -- already a small WebP
      <img
        src={drawing.picture}
        alt=""
        width={PICTURE_SIZE}
        height={PICTURE_SIZE}
        draggable={false}
        className={`af-symbol ${className}`}
      />
    );
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className={`af-icon shrink-0 ${className}`}>
      <path data-fill="" d={drawing.fill} />
      {drawing.lines.map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  );
}

export function BarrierIcon({ type, className }: Sized & { readonly type: BarrierType }) {
  return <Icon drawing={BARRIER_DRAWINGS[type]} className={className} />;
}

export function SourceIcon({ source, className }: Sized & { readonly source: BarrierSource }) {
  return <Icon drawing={SOURCE_DRAWINGS[source]} className={className} />;
}

export function PlaceIcon({ type, className }: Sized & { readonly type: DestinationTypeId }) {
  return <Icon drawing={PLACE_DRAWINGS[type]} className={className} />;
}

export function PageIcon({ href, className }: Sized & { readonly href: string }) {
  const drawing = PAGE_DRAWINGS[href];
  return drawing ? <Icon drawing={drawing} className={className} /> : null;
}

/** How far a report has come, as the coin that its map marker carries. */
export function StatusMark({
  state,
  className = "size-5",
}: Sized & { readonly state: VerificationState | "unknown" }) {
  return (
    <span aria-hidden="true" data-state={state} className={`af-coin ${className}`}>
      <Icon drawing={STATUS_DRAWINGS[state]} className="size-[72%]" />
    </span>
  );
}

/** An icon on a tinted tile, in its own colour. `tone` is a text colour class. */
export function IconTile({
  drawing,
  tone,
  className = "size-11",
}: Sized & { readonly drawing: Drawing; readonly tone: string }) {
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center rounded-control bg-[color-mix(in_srgb,currentColor_15%,transparent)] ring-1 ring-current/30 ring-inset ${tone} ${className}`}
    >
      <Icon drawing={drawing} className={"picture" in drawing ? "size-[86%]" : "size-[56%]"} />
    </span>
  );
}
