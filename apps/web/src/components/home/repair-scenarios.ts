export type ScenarioId = "today" | "one" | "both";
type Scenario = {
  readonly id: ScenarioId;
  readonly label: string;
  /** Corners repaired, in route order. */
  readonly fixed: number;
  /** Text alternative for the diagram. */
  readonly summary: string;
  readonly detail: string;
};

export const SCENARIOS: readonly [Scenario, ...Scenario[]] = [
  {
    id: "today",
    label: "Today",
    fixed: 0,
    summary: "Today: the trip from home to the clinic is blocked at the first corner.",
    detail:
      "Two corners on the way have no curb ramp. A wheelchair user cannot get past the first one.",
  },
  {
    id: "one",
    label: "Fix one corner",
    fixed: 1,
    summary: "One repair: the trip is still blocked at the second corner.",
    detail:
      "One new ramp alone opens nothing. A method that ranks barriers one at a time scores this repair as zero, so it may never be funded.",
  },
  {
    id: "both",
    label: "Fix both corners",
    fixed: 2,
    summary: "Both repairs: the whole trip is open from home to the clinic.",
    detail:
      "Funded together, the two repairs open the whole trip. That is why AccessForge chooses repairs as a group within the budget.",
  },
];

/** The scenario that plays at this share of the scroll, from 0 to 1. */
export function scenarioAt(progress: number): Scenario {
  const index = Math.min(Math.floor(progress * SCENARIOS.length), SCENARIOS.length - 1);
  return SCENARIOS[index] ?? SCENARIOS[0];
}
