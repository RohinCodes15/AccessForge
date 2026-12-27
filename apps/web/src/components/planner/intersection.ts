import { formatDollars, repairsCost } from "@/lib/city-planning";
import { recommended, type Network, type Plan } from "@/lib/planning-api";
import { project, type Point3 } from "@/components/home/iso";

// One made-up intersection where a plan's repairs are shown up close, in pictures that
// scripts/pictures/intersection.ts takes of the site's own 3D models. Its main street is split by
// a median, so every crossing has two halves and there is room for a dozen repairs. Pure numbers
// and words, so they can be checked without a screen.

export const PICTURES = {
  street: "/pictures/intersection-street.webp",
  repairs: "/pictures/intersection-repairs.webp",
} as const;
/** The part of the drawing that is shown. */
export const FRAME = { left: -392, top: -112, width: 784, height: 540 } as const;
/** The sidewalks are at height 0 and the street lies this much lower. */
export const CURB = 7;
export const TILE = { x: 0, y: 0, width: 440, depth: 440 } as const;
export const BLOCKS = [
  { x: 0, y: 0, width: 180, depth: 120, height: CURB },
  { x: 268, y: 0, width: 172, depth: 120, height: CURB },
  { x: 0, y: 184, width: 180, depth: 64, height: CURB },
  { x: 268, y: 184, width: 172, depth: 64, height: CURB },
  { x: 0, y: 312, width: 180, depth: 128, height: CURB },
  { x: 268, y: 312, width: 172, depth: 128, height: CURB },
] as const;

/** A place on a curb, and which way the street is from there. */
export type Spot = {
  readonly x: number;
  readonly y: number;
  readonly toStreet: readonly [x: number, y: number];
};
/**
 * Filled in this order. Curbs that face the reader come first, as a ramp shows best there, and the
 * first four are far apart, so their markers have room on a phone.
 */
export const SPOTS: readonly Spot[] = [
  { x: 292, y: 120, toStreet: [0, 1] },
  { x: 156, y: 248, toStreet: [0, 1] },
  { x: 156, y: 120, toStreet: [0, 1] },
  { x: 292, y: 248, toStreet: [0, 1] },
  { x: 180, y: 388, toStreet: [1, 0] },
  { x: 180, y: 44, toStreet: [1, 0] },
  { x: 156, y: 312, toStreet: [0, -1] },
  { x: 292, y: 312, toStreet: [0, -1] },
  { x: 292, y: 184, toStreet: [0, -1] },
  { x: 156, y: 184, toStreet: [0, -1] },
  { x: 268, y: 44, toStreet: [-1, 0] },
  { x: 268, y: 388, toStreet: [-1, 0] },
];
/** With this many repairs or fewer, markers can be nearly twice as big without touching. */
export const ROOMY_COUNT = 4;
/** The size of a marker's target, as a share of the drawing's width. */
export const TARGET_SHARE = { roomy: 0.145, crowded: 0.078 } as const;

/** What the sheet of pictures shows at every spot, from top to bottom. */
export const LOOKS = ["curb", "obstacle", "broken", "ramp", "slab"] as const;
export type Look = (typeof LOOKS)[number];
/** What a barrier of this type looks like here, and what replaces it. */
export function looksOf(type: string): { readonly barrier: Look; readonly repair: Look } {
  if (type === "missing_curb_ramp") return { barrier: "curb", repair: "ramp" };
  return { barrier: type === "obstruction" ? "obstacle" : "broken", repair: "slab" };
}
/** One picture of that sheet, and how far down in it the curb is. */
export const CELL = { width: 140, height: 120, foot: 76 } as const;

/** A point given as steps toward the street and along the curb. */
export const beside =
  ({ x, y, toStreet: [dx, dy] }: Spot) =>
  (out: number, along: number, z: number): Point3 => [
    x + dx * out + Math.abs(dy) * along,
    y + dy * out + Math.abs(dx) * along,
    z,
  ];

/** A repair's marker stands on its curb, this much above it. */
export const MARKER_HEIGHT = 56;
export function markerFoot(spot: Spot): readonly [x: number, y: number] {
  return project(spot.x, spot.y);
}

/** Everything above a patch of ground, so that what comes up through it shows only from there. */
export function above(corners: readonly Point3[]): string {
  const HIGH = 90;
  const seen = corners.map((corner) => project(...corner));
  const left = seen.reduce((a, b) => (b[0] < a[0] ? b : a));
  const right = seen.reduce((a, b) => (b[0] > a[0] ? b : a));
  const near = seen.reduce((a, b) => (b[1] > a[1] ? b : a));
  const path = [
    left,
    near,
    right,
    [right[0], right[1] - HIGH] as const,
    [left[0], left[1] - HIGH] as const,
  ];
  return `M${path.map((point) => point.join(" ")).join("L")}z`;
}
export const patch = (spot: Spot, from: number, to: number, half: number, z: number) => {
  const at = beside(spot);
  return [at(from, -half, z), at(from, half, z), at(to, half, z), at(to, -half, z)] as const;
};

export type ShownRepair = { readonly id: string; readonly type: string; readonly spot: Spot };

/** The repairs a plan selected, each at its own place, as far as there are places. */
export function shownRepairs(plan: Plan): readonly ShownRepair[] {
  const { network } = plan;
  return recommended(plan)
    .selected_repair_ids.slice(0, SPOTS.length)
    .map((id, index) => {
      const barrierId = network.repairs.find((repair) => repair.id === id)?.barrier_ids[0];
      const type = network.barriers.find((barrier) => barrier.id === barrierId)?.type ?? "";
      return { id, type, spot: SPOTS[index]! };
    });
}

/** Changes with every finished result, and with nothing else. */
export const resultKey = (plan: Plan): string =>
  [
    plan.dataset,
    plan.snapshot_id,
    plan.budget,
    plan.equity_weighting,
    ...recommended(plan).selected_repair_ids,
  ].join(" ");

/** Why a plan repairs nothing, claiming no more than the planner checked. */
export function noRepairReason(plan: Plan): string {
  const { network, budget } = plan;
  const cheapest = Math.min(...network.repairs.map(({ cost }) => cost));
  const money = formatDollars(budget);
  if (!network.repairs.length) return "This network has no priced repair to choose from.";
  if (cheapest > budget)
    return `The cheapest repair here typically costs ${formatDollars(cheapest)}, more than the ${money} budget.`;
  return recommended(plan).optimality_proven
    ? `No combination of repairs within ${money} improves modeled access.`
    : `The planner found no repair within ${money} that improves modeled access. It did not check every combination.`;
}

/** "$4,436, range $2,200 to $25,000", as far as the plan gives a range. */
export function costText(network: Network, id: string): string {
  const { low, typical, high } = repairsCost(network, [id]);
  return low === high
    ? formatDollars(typical)
    : `${formatDollars(typical)}, range ${formatDollars(low)} to ${formatDollars(high)}`;
}
