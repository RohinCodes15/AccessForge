import type { DestinationHover } from "./map-destinations";

// Pointer-only extra detail: the key names every colour, and nothing here is needed to use the map.
// The tag sits up and to the right of the pointer, flipping sides near an edge so it is never cut.
const TAG_GAP_PX = 14;
export function PlaceTag({
  hover,
  nearestBarrierM,
}: {
  readonly hover: DestinationHover;
  readonly nearestBarrierM: number;
}) {
  const shiftX = hover.isNearRight ? `calc(-100% - ${TAG_GAP_PX}px)` : `${TAG_GAP_PX}px`;
  const shiftY = hover.isNearTop ? `${TAG_GAP_PX}px` : `calc(-100% - ${TAG_GAP_PX}px)`;
  return (
    <span
      aria-hidden="true"
      className="pointer-events-none absolute z-10 flex max-w-64 flex-col rounded-control bg-ink px-3.5 py-2.5 text-caption text-canvas shadow-lift"
      style={{ left: hover.x, top: hover.y, transform: `translate(${shiftX}, ${shiftY})` }}
    >
      <span className="truncate text-small font-bold">{hover.name}</span>
      <span>
        {hover.typeLabel}
        {hover.otherCount > 0
          ? `, plus ${hover.otherCount} more ${hover.otherCount === 1 ? "place" : "places"} here`
          : null}
      </span>
      {Number.isFinite(nearestBarrierM) ? (
        <span className="mt-1 font-semibold">
          Nearest reported barrier: {Math.round(nearestBarrierM)} m
        </span>
      ) : null}
    </span>
  );
}
