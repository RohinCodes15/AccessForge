import type { Lane } from "@/components/routing/trip-lane";
import type { MethodPlan, Plan } from "@/lib/planning-api";
import type { RouteImpact } from "@/lib/routing-api";

// One trip under two ways of spending the same budget. Pure, so what the pictures say can be
// checked against the planner's answer.

export type TwoStreets = {
  readonly trip: RouteImpact;
  readonly together: { readonly plan: MethodPlan; readonly lane: Lane };
  readonly oneAtATime: { readonly plan: MethodPlan; readonly lane: Lane };
};

const isSameTrip = (a: RouteImpact, b: RouteImpact) =>
  a.origin_id === b.origin_id &&
  a.destination_id === b.destination_id &&
  a.profile_id === b.profile_id;

/**
 * A trip that is closed today, opens when repairs are chosen together, and stays closed when they
 * are chosen one at a time. Null when the planner did not compare the two, or found no such trip.
 */
export function twoStreets(plan: Plan): TwoStreets | null {
  const together = plan.plans.find(({ method }) => method === "exhaustive");
  const oneAtATime = plan.plans.find(({ method }) => method === "B3");
  // Without its trips, nothing says that the second plan leaves this one closed.
  if (!together?.route_impacts || !oneAtATime?.route_impacts) return null;
  const others = oneAtATime.route_impacts;
  const trip = together.route_impacts.find(
    (impact) =>
      impact.modeled_reach_before === 0 &&
      impact.modeled_reach_after > 0 &&
      !others.some((other) => isSameTrip(other, impact) && other.modeled_reach_after > 0),
  );
  if (!trip) return null;
  const barriers = plan.network.repairs
    .filter(({ id }) => trip.contributing_repair_ids.includes(id))
    .flatMap(({ id, barrier_ids }) =>
      barrier_ids.map((barrierId) => ({
        id: barrierId,
        repair: id,
        type: plan.network.barriers.find((barrier) => barrier.id === barrierId)?.type ?? "",
      })),
    );
  const laneFor = (chosen: MethodPlan, end: Lane["end"]): Lane => {
    const marks = barriers.map(({ id, repair, type }, index) => ({
      id,
      type,
      at: (index + 1) / (barriers.length + 1),
      kind: chosen.selected_repair_ids.includes(repair)
        ? ("repaired" as const)
        : ("blocking" as const),
    }));
    const stop = marks.find(({ kind }) => kind === "blocking");
    return { length: 1, reach: end === "arrives" ? 1 : (stop?.at ?? 0.5), end, marks };
  };
  return {
    trip,
    together: { plan: together, lane: laneFor(together, "arrives") },
    oneAtATime: { plan: oneAtATime, lane: laneFor(oneAtATime, "blocked") },
  };
}
