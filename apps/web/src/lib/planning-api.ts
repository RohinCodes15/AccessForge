import { BARRIER_TYPE_LABELS, type BarrierType } from "./barriers";
import type { RouteImpact } from "./routing-api";
// Mirrors FastAPI's PlanView (services/api/accessforge_api/planning_schemas.py).
// Every number here is a modeled engine output, on the Fremont pilot or a fictional network.

export const DATASETS = [
  "fremont_pilot",
  "city:dc",
  "city:seattle",
  "city:chicago",
  "city:st-louis",
  "city:columbus",
  "city:paterson",
  "city:pittsburgh",
  "city:teaneck",
  "corridor",
  "grid_scattered",
  "grid_clustered",
] as const;
export type Dataset = (typeof DATASETS)[number] | "city:fremont";
/** Real city networks, planned from the map; `slug` is a city page slug. */
export type CityDataset = `city:${string}`;
export const isCityDataset = (dataset: Dataset | CityDataset) =>
  dataset === "fremont_pilot" || dataset.startsWith("city:");
export const PILOT_DATASET: Dataset = "fremont_pilot";
const CITY_PREFIX = "city:";
/** The city page a network belongs to, or null for a made-up one. */
export function citySlug(dataset: Dataset): string | null {
  if (dataset === PILOT_DATASET) return "fremont";
  return dataset.startsWith(CITY_PREFIX) ? dataset.slice(CITY_PREFIX.length) : null;
}

export const DATASET_LABELS: Record<Dataset, string> = {
  fremont_pilot: "Fremont streets (OpenStreetMap)",
  "city:fremont": "Fremont streets (OpenStreetMap)",
  "city:dc": "Washington, DC streets (OpenStreetMap)",
  "city:seattle": "Seattle streets (OpenStreetMap)",
  "city:chicago": "Chicago, IL streets (OpenStreetMap)",
  "city:st-louis": "St. Louis, MO streets (OpenStreetMap)",
  "city:columbus": "Columbus, OH streets (OpenStreetMap)",
  "city:paterson": "Paterson, NJ streets (OpenStreetMap)",
  "city:pittsburgh": "Pittsburgh, PA streets (OpenStreetMap)",
  "city:teaneck": "Teaneck, NJ streets (OpenStreetMap)",
  corridor: "Two-barrier corridor",
  grid_scattered: "Street grid, scattered barriers",
  grid_clustered: "Street grid, clustered barriers",
};
export const DATASET_NOTES: Record<Dataset, string> = {
  fremont_pilot:
    "The walking network, homes (2020 census blocks), and destinations around Fremont BART. Barriers are raised curbs mapped in OpenStreetMap plus community reports of severity 3 or higher, verified or not. Budget is in USD.",
  "city:fremont": "Modeled plans for the ingested Fremont network. Enter a budget in USD.",
  "city:dc": "Modeled plans for the ingested Washington, DC network. Enter a budget in USD.",
  "city:seattle": "Modeled plans for the ingested Seattle network. Enter a budget in USD.",
  "city:chicago": "Modeled plans for Chicago, IL. Enter a budget in USD.",
  "city:st-louis": "Modeled plans for St. Louis, MO. Enter a budget in USD.",
  "city:columbus": "Modeled plans for Columbus, OH. Enter a budget in USD.",
  "city:paterson": "Modeled plans for Paterson, NJ. Enter a budget in USD.",
  "city:pittsburgh": "Modeled plans for Pittsburgh, PA. Enter a budget in USD.",
  "city:teaneck": "Modeled plans for Teaneck, NJ. Enter a budget in USD.",
  corridor:
    "One home, one clinic, and two step barriers in a row. Fixing only one of them opens nothing for a wheelchair user.",
  grid_scattered: "A 4 by 3 block grid with eight barriers placed at random.",
  grid_clustered: "A 4 by 3 block grid with eight barriers placed next to each other.",
};

export const METHODS = ["exhaustive", "B3", "B1", "B2"] as const;
export type Method = (typeof METHODS)[number];
export const RECOMMENDED_METHOD: Method = "exhaustive";

export const METHOD_LABELS: Record<Method, string> = {
  exhaustive: "Best combination",
  B3: "One repair at a time",
  B1: "Worst severity first",
  B2: "Nearby destinations and residents",
};
export const METHOD_NOTES: Record<Method, string> = {
  exhaustive: "Checks every affordable combination. Proven best for this model, not for reality.",
  B3: "Keeps adding the single repair with the most gain per cost. Misses repairs that only help together.",
  B1: "Funds the most severe barriers first and ignores how routes connect.",
  B2: "Scores each barrier by what is nearby and ignores how routes connect.",
};

export type Explanation = {
  readonly repair_id: string;
  readonly marginal_delta_a: number;
  readonly profiles_benefiting: readonly string[];
  readonly destination_categories: readonly string[];
  readonly complementary_repair_ids: readonly string[];
  readonly stable_under_cost_perturbation: boolean;
};
/** Places and people with a modeled wheelchair trip that the repairs make possible. */
export type WheelchairImpact = {
  /** Everyone in the Census blocks that gain a trip; null where homes are only sample points. */
  readonly residents: number | null;
  readonly sample_origins: number | null;
  readonly clinics: number;
  readonly transit_stops: number;
};

export type MethodPlan = {
  readonly wheelchair_impact?: WheelchairImpact | null;
  readonly route_impacts?: readonly RouteImpact[];
  readonly method: Method;
  readonly selected_repair_ids: readonly string[];
  readonly total_cost: number;
  readonly accessibility_after: number;
  readonly delta_a: number;
  readonly delta_a_by_profile: Readonly<Record<string, number>>;
  readonly delta_a_by_group: Readonly<Record<string, number>>;
  readonly optimality_proven: boolean;
  readonly explanations: readonly Explanation[];
};
export type Network = {
  readonly nodes: readonly {
    id: string;
    x_m: number;
    y_m: number;
    /** WGS84 position; only real networks have one. */
    lng?: number | null;
    lat?: number | null;
  }[];
  readonly edges: readonly { id: string; u: string; v: string; length_m: number }[];
  readonly barriers: readonly {
    id: string;
    edge_id: string | null;
    node_id: string | null;
    type: string;
    severity: number;
  }[];
  readonly repairs: readonly {
    id: string;
    barrier_ids: readonly string[];
    cost: number;
    cost_low?: number | null;
    cost_high?: number | null;
    cost_explanation?: string | null;
    cost_sources?: readonly { tier: string; name: string; url: string }[];
  }[];
  readonly origins: readonly { id: string; node_id: string; weight: number; group: string }[];
  readonly destinations: readonly {
    id: string;
    node_id: string;
    category: string;
    weight: number;
    name?: string | null;
  }[];
  readonly profiles: readonly {
    id: string;
    weight: number;
    impassable_types: readonly string[];
    threshold_m: number;
  }[];
};
export type Plan = {
  readonly equity_weighting?: boolean;
  readonly bundled_network?: boolean;
  readonly currency?: "USD" | null;
  readonly snapshot_id?: string;
  /** Fremont pilot only: the plan includes every barrier recorded before this time (ISO 8601). */
  readonly barriers_as_of?: string | null;
  readonly dataset: Dataset;
  readonly synthetic: boolean;
  readonly budget: number;
  readonly total_repair_cost: number;
  readonly accessibility_before: number;
  readonly cost_perturbation_fraction: number;
  readonly engine_version: string;
  readonly network: Network;
  readonly plans: readonly MethodPlan[];
  /** Set when the service could not answer and this plan was worked out earlier (saved-plans.ts). */
  readonly saved?: SavedNote;
};
export type SavedNote = {
  /** ISO 8601. */
  readonly computed_at: string;
  /** The dearest plan that was saved, rounded up to a slider step. */
  readonly largest_budget: number;
  /** The budgets at which the plan changes, cheapest first, with how many repairs each pays for. */
  readonly steps: readonly { readonly cost: number; readonly repairs: number }[];
  /** The saved wheelchair trip that shows best what the planner's opening budget does. */
  readonly trip: { readonly origin: string; readonly destination: string };
  /** Routes were saved between these homes and these places only. */
  readonly origin_ids: readonly string[];
  readonly destination_ids: readonly string[];
};

export const MAX_BUDGET = 1_000_000;
const REQUEST_TIMEOUT_MS = 30_000;
const TOO_MANY_REQUESTS = 429;
const SERVER_ERROR = 500;
const SERVICE_UNAVAILABLE = 503;

// City budgets are in USD; 20 buys both fictional corridor
// repairs. Each default makes the first run show a pair.
const PILOT_DEFAULT_BUDGET = 10_000;
// The least that buys a plan worth comparing: both barriers of the corridor, two on a grid.
const CORRIDOR_DEFAULT_BUDGET = 20;
const GRID_DEFAULT_BUDGET = 40;

export function defaultBudget(dataset: Dataset): number {
  if (isCityDataset(dataset)) return PILOT_DEFAULT_BUDGET;
  return dataset === "corridor" ? CORRIDOR_DEFAULT_BUDGET : GRID_DEFAULT_BUDGET;
}

/** Empty when the budget is usable for the dataset, otherwise the message to show. */
export function budgetProblem(_dataset: Dataset, budget: number | null): string {
  if (budget === null) return `Enter a budget between 0 and ${formatNumber(MAX_BUDGET)}.`;
  return "";
}

/** Returns the budget, or null when the text is not a usable amount. */
export function parseBudget(text: string): number | null {
  const value = Number(text);
  return text.trim() !== "" && Number.isFinite(value) && value >= 0 && value <= MAX_BUDGET
    ? value
    : null;
}

/** A plan the same engine worked out earlier. The file is fetched only when it is needed. */
export async function fetchSavedPlan(
  dataset: Dataset | CityDataset,
  budget: number,
): Promise<Plan> {
  const { loadSavedPlans, savedPlan } = await import("./saved-plans");
  return savedPlan(await loadSavedPlans(dataset), budget);
}

/** The live plan, or for a city the saved one when the service cannot answer. */
export async function fetchPlan(
  dataset: Dataset | CityDataset,
  budget: number,
  signal: AbortSignal,
  equityWeighting = true,
): Promise<Plan> {
  // Saved plans count clinics, transit stops and schools more, so they cannot stand in for others.
  const orSaved = (problem: Error) =>
    isCityDataset(dataset) && equityWeighting
      ? fetchSavedPlan(dataset, budget).catch(() => Promise.reject(problem))
      : Promise.reject(problem);
  const query = new URLSearchParams({ dataset, budget: String(budget) });
  if (!equityWeighting) query.set("equity_weighting", "false");
  let response: Response;
  try {
    const timeout = AbortSignal.timeout(REQUEST_TIMEOUT_MS);
    response = await fetch(`/api/planning/plans?${query}`, {
      signal: AbortSignal.any([signal, timeout]),
      cache: "no-store",
    });
  } catch (error) {
    if (signal.aborted) throw error;
    return orSaved(new Error("Cannot reach the planning service. Please try again."));
  }
  if (response.status === TOO_MANY_REQUESTS)
    throw new Error("Too many planning runs. Wait a minute before trying again.");
  if (response.status === SERVICE_UNAVAILABLE && isCityDataset(dataset))
    return orSaved(new Error("The city plans are unavailable or still being prepared."));
  const failed = new Error("The planning service could not complete this run. Please try again.");
  if (response.status >= SERVER_ERROR) return orSaved(failed);
  if (!response.ok) throw failed;
  try {
    return (await response.json()).data as Plan;
  } catch {
    throw new Error("The planning service returned an unreadable response. Please try again.");
  }
}

export function recommended(plan: Plan): MethodPlan {
  const best =
    plan.plans.find((item) => item.method === RECOMMENDED_METHOD) ??
    plan.plans.find((item) => item.method === "B3");
  if (!best) throw new Error("Planning result is missing the recommended method.");
  return best;
}

const NUMBER_FORMAT = new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 });
export function formatNumber(value: number): string {
  return NUMBER_FORMAT.format(value);
}

const AS_OF_FORMAT = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeStyle: "short" });
/** "Includes reports and reviews recorded up to …", or null when the plan has no valid time. */
export function barriersAsOfText(plan: Plan): string | null {
  const time = plan.barriers_as_of ? new Date(plan.barriers_as_of) : null;
  if (!time || Number.isNaN(time.getTime())) return null;
  return `Includes reports and reviews recorded up to ${AS_OF_FORMAT.format(time)}.`;
}

/** Plain words for the first barrier a repair removes, e.g. "step on segment e0". */
export function repairTarget(network: Network, repairId: string): string {
  const repair = network.repairs.find((item) => item.id === repairId);
  return (repair?.barrier_ids ?? [])
    .map((id) => network.barriers.find((barrier) => barrier.id === id))
    .map((barrier) =>
      barrier
        ? `${barrier.type} on ${barrier.edge_id ? `segment ${barrier.edge_id}` : `node ${barrier.node_id}`}`
        : "unknown barrier",
    )
    .join(", ");
}

/** Display name numbered in the network's own order, e.g. "Repair 4". Exports keep raw ids. */
export function repairName(network: Network, repairId: string): string {
  const index = network.repairs.findIndex((item) => item.id === repairId);
  return index === -1 ? repairId : `Repair ${index + 1}`;
}

export function repairNames(network: Network, repairIds: readonly string[]): string {
  return repairIds.length ? repairIds.map((id) => repairName(network, id)).join(", ") : "None";
}

/** Resident-facing description, e.g. "Missing curb ramp at a corner"; no internal ids. */
export function repairSummary(network: Network, repairId: string): string {
  const repair = network.repairs.find((item) => item.id === repairId);
  const barriers = (repair?.barrier_ids ?? []).flatMap(
    (id) => network.barriers.find((barrier) => barrier.id === id) ?? [],
  );
  if (!barriers.length) return "Unknown barrier";
  return barriers
    .map((barrier) => {
      const label =
        BARRIER_TYPE_LABELS[barrier.type as BarrierType] ??
        capitalize(barrier.type.replaceAll("_", " "));
      return `${label} ${barrier.edge_id ? "on a sidewalk segment" : "at a corner"}`;
    })
    .join("; ");
}

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

const NOT_A_DETERMINATION =
  "Not an inspection, a compliance determination, a cost estimate, or a safe route.";

export function exportNotice(plan: Plan): string {
  return plan.synthetic
    ? `Modeled estimate on a synthetic demonstration network. ${NOT_A_DETERMINATION}`
    : `Modeled estimate on the ${plan.dataset === PILOT_DATASET || plan.dataset === "city:fremont" ? "Fremont pilot network from OpenStreetMap" : DATASET_LABELS[plan.dataset]}, with unverified barriers. ${NOT_A_DETERMINATION}`;
}

const PLAN_METHODOLOGY =
  "Modeled access = population-weighted destinations reachable within a fixed distance per mobility profile. Each method picks repairs within the budget; exhaustive search is exact for the model.";

function csvCell(value: string | number | boolean): string {
  const text = String(value);
  return /[",\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

/** One row per method and selected repair, with provenance in the leading rows. */
export function planCsv(plan: Plan, generatedAt: Date = new Date()): string {
  const rows: (string | number | boolean)[][] = [
    ["notice", exportNotice(plan)],
    ["generated_at", generatedAt.toISOString()],
    [
      "source",
      plan.synthetic
        ? "AccessForge repair planner, synthetic network generated by the engine"
        : `AccessForge repair planner, ${DATASET_LABELS[plan.dataset]}: OpenStreetMap (ODbL), 2020 Census blocks`,
    ],
    ["methodology", PLAN_METHODOLOGY],
    ["cost_units", plan.synthetic ? "Relative synthetic units, not dollars" : "Modeled USD"],
    ["dataset", plan.dataset],
    ["engine_version", plan.engine_version],
    [plan.synthetic ? "budget_cost_units" : "budget_usd", plan.budget],
    ...(!plan.synthetic && plan.equity_weighting !== undefined
      ? [["equity_weighting", plan.equity_weighting]]
      : []),
    ["modeled_access_before", plan.accessibility_before],
    [],
    [
      "method",
      "repair_id",
      "fixes",
      "cost_units",
      "method_total_cost",
      "method_modeled_gain",
      "modeled_access_after",
    ],
  ];
  for (const item of plan.plans) {
    const costs = new Map(plan.network.repairs.map((repair) => [repair.id, repair.cost]));
    const ids = item.selected_repair_ids.length ? item.selected_repair_ids : [""];
    for (const id of ids)
      rows.push([
        item.method,
        id,
        id ? repairTarget(plan.network, id) : "no repair selected",
        id ? (costs.get(id) ?? "") : 0,
        item.total_cost,
        item.delta_a,
        item.accessibility_after,
      ]);
  }
  return rows.map((row) => row.map(csvCell).join(",")).join("\n");
}

export function dataUri(mediaType: string, text: string): string {
  return `data:${mediaType};charset=utf-8,${encodeURIComponent(text)}`;
}
