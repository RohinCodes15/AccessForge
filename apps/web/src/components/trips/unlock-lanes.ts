import type { Lane, LaneMark } from "@/components/routing/trip-lane";
import type { TripAnalysis } from "@/lib/trips-api";

/** Where a trip that repairs do not open runs out: past the last repair, short of the end. */
const STILL_CLOSED_AT = 0.86;

/** Crossings in the order the service lists them, spread evenly: it gives no distances. */
const marks = (analysis: TripAnalysis, kind: LaneMark["kind"]): readonly LaneMark[] =>
  analysis.crossings.map(({ node_id }, index) => ({
    id: node_id,
    type: "missing_curb_ramp",
    at: (index + 1) / (analysis.crossings.length + 1),
    kind,
  }));

/** The trip as it is modeled today. */
export function laneToday(analysis: TripAnalysis): Lane {
  if (analysis.baseline_reachable) return { length: 1, reach: 1, end: "arrives", marks: [] };
  const blocking = marks(analysis, "blocking");
  return {
    length: 1,
    reach: blocking[0]?.at ?? 0.5,
    end: "blocked",
    marks: blocking,
    // The service walks the path from its start and lists each crossing as it meets it.
    isOrdered: true,
  };
}

/** The same trip with every listed crossing repaired. */
export function laneRepaired(analysis: TripAnalysis): Lane {
  const isOpen = analysis.combined_reachable;
  return {
    length: 1,
    reach: isOpen ? 1 : STILL_CLOSED_AT,
    end: isOpen ? "arrives" : "blocked",
    marks: marks(analysis, "repaired").map((mark) => ({ ...mark, at: mark.at * STILL_CLOSED_AT })),
  };
}
