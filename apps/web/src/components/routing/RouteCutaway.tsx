import { Badge } from "@/components/ui/Badge";
import { BARRIER_TYPE_LABELS, type BarrierType } from "@/lib/barriers";
import { repairName, type Network } from "@/lib/planning-api";
import type { RouteBarrier } from "@/lib/routing-api";

/** The block of street that shows a barrier, and the one that shows its repair. */
function looksOf(type: string): readonly [blocked: string, repaired: string] {
  // Networks also call one step or several a barrier: a curb without a ramp.
  if (!(type in BARRIER_TYPE_LABELS) || type === "missing_curb_ramp")
    return ["missing_curb_ramp", "fixed_ramp"];
  return [type, "fixed_walk"];
}

/** One barrier of the trip and, where the model recommends one, its repair. */
export function RouteCutaway({
  barrier,
  repair,
  network,
}: {
  readonly barrier: RouteBarrier;
  readonly repair: Network["repairs"][number] | undefined;
  readonly network: Network;
}) {
  const [blocked, repaired] = looksOf(barrier.type);
  const pictures = [
    { look: blocked, caption: BARRIER_TYPE_LABELS[barrier.type as BarrierType] ?? "Step" },
    ...(repair ? [{ look: repaired, caption: "Proposed repair" }] : []),
  ];
  return (
    <div className="af-cutaway">
      <h3 className="af-h3">
        {barrier.blocks_profile ? "Blocking barrier" : "Barrier on this trip"}
        {repair ? " and proposed repair" : ""}
      </h3>
      <div className="mt-3 grid grid-cols-2 gap-3">
        {pictures.map(({ look, caption }) => (
          <figure key={look}>
            {/* eslint-disable-next-line @next/next/no-img-element -- small and already sized */}
            <img
              src={`/pictures/curb-${look}.webp`}
              alt=""
              width={640}
              height={480}
              className="aspect-4/3 w-full rounded-control bg-linear-to-b from-raised to-canvas object-contain"
            />
            <figcaption className="mt-1.5 text-small font-semibold text-ink">{caption}</figcaption>
          </figure>
        ))}
      </div>
      <p className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-small">
        <Badge
          label={barrier.verified ? "Verified barrier" : "Unverified barrier"}
          tone={barrier.verified ? "success" : "warning"}
        />
        {barrier.blocks_profile
          ? "Blocks the way for this traveler."
          : "Does not block this traveler."}
      </p>
      <p className="mt-2 text-small">
        {repair
          ? `Modeled repair: ${repairName(network, repair.id)}.`
          : "The plan for this budget does not repair it."}
      </p>
      <p className="mt-1 text-caption text-muted">Illustrative pictures, not photos of the site.</p>
    </div>
  );
}
