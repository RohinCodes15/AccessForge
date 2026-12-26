import { BARRIER_TYPE_LABELS, type BarrierType } from "@/lib/barriers";
import { stoppedBy } from "@/components/scene/ride-plan";
import type { Lane } from "./trip-lane";

/** The example networks have kinds of their own. */
const EXAMPLE_LABELS: Readonly<Record<string, string>> = {
  step: "Step",
  steps: "Steps",
  rough: "Rough surface",
  signal: "Signal",
};
const nameOf = (type: string) =>
  BARRIER_TYPE_LABELS[type as BarrierType] ?? EXAMPLE_LABELS[type] ?? "Barrier";

/** What the ride shows, in words. */
export function rideWords(lane: Lane): string {
  const stop = stoppedBy(lane);
  const name = stop ? nameOf(stop.type) : "";
  if (lane.end === "unsure")
    return stop
      ? `${name} on this route. Whether this traveler gets past it is not verified.`
      : "Whether this traveler gets through is not verified.";
  if (lane.end === "out of range")
    return "No path connects these places within the distance limit.";
  if (lane.end === "blocked") {
    const blocking = lane.marks.filter(({ kind }) => kind === "blocking").length;
    if (!stop) return "Recorded barriers block every path.";
    if (blocking === 1) return `${name} stops this traveler.`;
    return lane.isOrdered
      ? `${name} stops this traveler. It is the first of ${blocking} on the way.`
      : `${name} stops this traveler. It is one of ${blocking} on the way. Their order is not known.`;
  }
  const repaired = lane.marks.filter(({ kind }) => kind === "repaired").length;
  if (repaired === 0) return "This traveler gets through in the model.";
  return `This traveler gets through in the model, past ${repaired === 1 ? "one repair" : `${repaired} repairs`}.`;
}
