import { formatDollars, repairsCost } from "@/lib/city-planning";
import { recommended, type Network, type Plan } from "@/lib/planning-api";
import { project, type Point3 } from "@/components/home/iso";

// One made-up intersection where a plan's repairs are shown up close, in pictures that
// scripts/pictures/intersection.ts takes of the site's own 3D models, and live in 3D over them. Its
// main street is split by a median, so every crossing has two halves and there is room for many
// repairs. Pure numbers and words, so they can be checked without a screen.

export const PICTURES = {
  street: "/pictures/intersection-street.webp",
  repairs: "/pictures/intersection-repairs.webp",
} as const;
/** The part of the drawing that is shown. */
export const FRAME = { left: -392, top: -162, width: 784, height: 606 } as const;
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
 * Someone at the apartments wants to get to the clinic. These two places are on their way, one for
 * a curb without a ramp and one for something on the sidewalk, and the first repair of each kind
 * goes there. How far they get follows the plan: see `tripOf`.
 */
export const TRIP_SPOTS = {
  curb: { x: 180, y: 44, toStreet: [1, 0] },
  sidewalk: { x: 292, y: 120, toStreet: [0, 1] },
} as const satisfies Record<string, Spot>;
/** Further ramps fill these from the first on, and other repairs from the last. */
const OTHER_SPOTS: readonly Spot[] = [
  { x: 156, y: 248, toStreet: [0, 1] },
  { x: 292, y: 248, toStreet: [0, 1] },
  { x: 180, y: 388, toStreet: [1, 0] },
  { x: 292, y: 312, toStreet: [0, -1] },
  { x: 156, y: 312, toStreet: [0, -1] },
  { x: 156, y: 120, toStreet: [0, 1] },
  { x: 292, y: 184, toStreet: [0, -1] },
  { x: 156, y: 184, toStreet: [0, -1] },
  { x: 268, y: 388, toStreet: [-1, 0] },
];
export const SPOTS: readonly Spot[] = [TRIP_SPOTS.curb, TRIP_SPOTS.sidewalk, ...OTHER_SPOTS];

/** The largest a marker's target may be, as a share of the drawing's width. */
const LARGEST_TARGET = 0.145;
/** How large the targets at these places can be without touching. */
export function targetShare(spots: readonly Spot[]): number {
  const feet = spots.map(markerFoot);
  const gaps = feet.flatMap(([x, y], index) =>
    feet.slice(index + 1).map(([otherX, otherY]) => Math.hypot(x - otherX, y - otherY)),
  );
  return Math.min(LARGEST_TARGET, ...gaps.map((gap) => gap / FRAME.width));
}

/** What the sheet of pictures shows at every spot, from top to bottom. */
export const LOOKS = ["curb", "obstacle", "broken", "ramp", "slab"] as const;
export type Look = (typeof LOOKS)[number];
/** What a barrier of this type looks like here, and what replaces it. */
export function looksOf(type: string): { readonly barrier: Look; readonly repair: Look } {
  if (isRamp(type)) return { barrier: "curb", repair: "ramp" };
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

export type ShownRepair = {
  readonly id: string;
  readonly type: string;
  readonly spot: Spot;
  /** Whether the plan pays for it. The others stay barriers. */
  readonly isSelected: boolean;
};

/** More barriers than this would hide the street, and what the plan does repair. */
const MOST_UNDONE = 4;
const isRamp = (type: string) => type === "missing_curb_ramp";

/**
 * The repairs of a plan, each at its own place, as far as there are places: the selected ones
 * first, then a few that it leaves undone. A repair that is left undone stands on the way to the
 * clinic only when nothing is selected.
 */
export function shownRepairs(plan: Plan): readonly ShownRepair[] {
  const { network } = plan;
  const types = new Map(network.barriers.map(({ id, type }) => [id, type]));
  const chosen = recommended(plan).selected_repair_ids;
  const isChosen = new Set(chosen);
  const undone = network.repairs
    .map(({ id }) => id)
    .filter((id) => !isChosen.has(id))
    .slice(0, MOST_UNDONE);
  const typeOf = new Map(
    network.repairs.map(({ id, barrier_ids: [first] }) => [id, types.get(first ?? "") ?? ""]),
  );
  let free: readonly Spot[] = SPOTS;
  return [...chosen, ...undone].flatMap((id) => {
    const type = typeOf.get(id) ?? "";
    const isSelected = isChosen.has(id);
    const onTrip = isRamp(type) ? TRIP_SPOTS.curb : TRIP_SPOTS.sidewalk;
    const others = free.filter((spot) => OTHER_SPOTS.includes(spot));
    const isTripsTurn = free.includes(onTrip) && (isSelected || !chosen.length);
    const spot = isTripsTurn ? onTrip : others.at(isRamp(type) ? 0 : -1);
    if (!spot) return [];
    free = free.filter((other) => other !== spot);
    return [{ id, type, spot, isSelected }];
  });
}

/** How far a wheelchair user gets on this street once the repairs are done. */
export type Trip = "none" | "across" | "clinic";
/** Shows no more than the plan models: a way across for any trip gained, a clinic only for one. */
export function tripOf(plan: Plan): Trip {
  const { delta_a_by_profile: gains, wheelchair_impact: impact } = recommended(plan);
  if (!((gains.wheelchair ?? 0) > 0)) return "none";
  return impact?.clinics ? "clinic" : "across";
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
