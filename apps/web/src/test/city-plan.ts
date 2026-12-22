import type { Plan } from "@/lib/planning-api";
import corridorPlan from "./corridor-plan.json" with { type: "json" };
import corridorRoute from "./corridor-route.json" with { type: "json" };

// The engine's corridor (home, two barriers in a row, clinic), placed on a map as curb ramps.
const LONGITUDES = [-121.98, -121.979, -121.978];
export function cityPlan(dollars: number, chosen: readonly string[], gain: number): Plan {
  const corridor = corridorPlan as unknown as Plan;
  return {
    ...corridor,
    budget: dollars,
    snapshot_id: "snapshot-1",
    network: {
      ...corridor.network,
      nodes: corridor.network.nodes.map((node, index) => ({
        ...node,
        lng: LONGITUDES[index],
        lat: 37.55,
      })),
      barriers: corridor.network.barriers.map((item) => ({ ...item, type: "missing_curb_ramp" })),
      profiles: corridor.network.profiles.map((profile) => ({
        ...profile,
        impassable_types: profile.id === "wheelchair" ? ["missing_curb_ramp"] : [],
      })),
      repairs: corridor.network.repairs.map((item) => ({
        ...item,
        cost: 4436,
        cost_low: 2200,
        cost_high: 25_000,
      })),
    },
    // City-sized networks answer with the greedy method only.
    plans: [
      {
        ...corridor.plans[0],
        method: "B3",
        selected_repair_ids: chosen,
        delta_a: gain,
        accessibility_after: 10 + gain,
      },
    ],
  };
}
/** Like the API: spends up to the dollars asked for. */
export const planFor = (dollars: number) =>
  dollars >= 8872
    ? cityPlan(dollars, ["r0", "r1"], 10)
    : cityPlan(dollars, dollars >= 4436 ? ["r0"] : [], dollars >= 4436 ? 4 : 0);
// The street bends, so a straight line between nodes would not match it.
export const STREET = [
  [
    [-121.98, 37.55],
    [-121.9795, 37.5501],
    [-121.979, 37.55],
  ],
  [
    [-121.979, 37.55],
    [-121.978, 37.55],
  ],
];
/** Like /routing/city-analysis: both repairs open the street, which is blocked until then. */
export function streetRoute(dollars: number) {
  const { current, after_repairs: after, affecting_barriers: barriers } = corridorRoute;
  const blocked = { ...current, geometry: null, barriers_avoided: [] };
  const open = {
    ...after,
    geometry: { type: "MultiLineString", coordinates: STREET },
    barriers_avoided: barriers.map((item) => ({ ...item, type: "missing_curb_ramp" })),
  };
  return {
    ...corridorRoute,
    threshold_m: null,
    origin: { node_id: "a", coordinates: [-121.98, 37.55], snap_distance_m: 12 },
    destination: { node_id: "c", coordinates: [-121.978, 37.55], snap_distance_m: 0 },
    recommended_repair_ids: dollars >= 8872 ? ["r0", "r1"] : [],
    current: blocked,
    after_repairs: dollars >= 8872 ? open : blocked,
  };
}
