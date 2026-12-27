import type { Barrier } from "@/lib/barriers";
import { repairStage } from "@/lib/repair-stage";

/** The barrier as a block of street, at the stage of its repair that is stored with it. */
export function StagePicture({ barrier }: { readonly barrier: Barrier }) {
  const stage = repairStage(barrier);
  if (!stage) return null;
  return (
    <figure className="mt-4 overflow-hidden rounded-card bg-canvas/70">
      {/* eslint-disable-next-line @next/next/no-img-element -- already a small WebP */}
      <img
        // A new stage comes in instead of swapping under the eye.
        key={stage.picture}
        src={`/pictures/${stage.picture}.webp`}
        alt=""
        width={640}
        height={480}
        className="af-fade -mt-5 -mb-5 h-auto w-full"
      />
      <figcaption className="af-divider relative border-t bg-surface/80 px-4 py-3 text-small text-muted">
        <span className="block font-semibold text-ink">{stage.caption}</span>
        Drawing of this kind of barrier, not of this place.
      </figcaption>
    </figure>
  );
}
