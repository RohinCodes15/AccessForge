import { BARRIER_TYPE_LABELS, type BarrierType } from "@/lib/barriers";
import { dollars, UNIT_COSTS } from "./block-story";

// What the reader can do at the three steps of "how it works", and what scrolling does for someone
// who only reads. Pure, so that the story can be checked without a screen.

/** What stands before the camera, in turn. The reports to verify come in the same order. */
export const SUBJECTS = [
  "missing_curb_ramp",
  "surface_problem",
  "obstruction",
] as const satisfies readonly BarrierType[];

export type Decision = "verified" | "rejected";
export type Story = {
  readonly photos: number;
  /** The last photo has its pin on the map. */
  readonly isPinned: boolean;
  /** Every decision, oldest first. A new report follows each of them. */
  readonly log: readonly Decision[];
  readonly budget: number;
  /** Someone has set the budget, so scrolling leaves it alone. */
  readonly hasOwnBudget: boolean;
  /** The reader did the last thing, not the scroll. */
  readonly isOwn: boolean;
  /** How many of the turns below have passed. */
  readonly turns: number;
};
export type Act =
  | { readonly kind: "photo" }
  | { readonly kind: "pin" }
  | { readonly kind: "decide"; readonly decision: Decision }
  | { readonly kind: "budget"; readonly dollars: number }
  /** The page has got this far, counted in steps. */
  | { readonly kind: "scroll"; readonly steps: number };

export const START: Story = {
  photos: 0,
  isPinned: false,
  log: [],
  budget: 0,
  hasOwnBudget: false,
  isOwn: false,
  turns: 0,
};

const SLAB = UNIT_COSTS.trip_hazard_fix;
const RAMP = UNIT_COSTS.curb_ramp;
const ALL = SLAB + 2 * RAMP;
/** Where the slider's lamps stand: the budgets at which another trip opens. */
export const TRIPS_OPEN_AT = [SLAB, ALL] as const;

type Plan = { readonly spent: number; readonly opened: 0 | 1 | 2; readonly why: string };

/** The repairs that open the most trips for this much money, and why it is these. */
export function planFor(budget: number): Plan {
  if (budget >= ALL)
    return {
      spent: ALL,
      opened: 2,
      why: "Both ramps fit now. Together they open the way to the library.",
    };
  if (budget >= SLAB + RAMP)
    return {
      spent: SLAB,
      opened: 1,
      why: `One ramp costs about ${dollars(RAMP)}. Alone it opens nothing, so the plan leaves it out.`,
    };
  if (budget >= SLAB)
    return {
      spent: SLAB,
      opened: 1,
      why: `Leveling the lifted slab costs ${dollars(SLAB)} and opens the way to the park.`,
    };
  return { spent: 0, opened: 0, why: "No money yet, so both trips stay blocked." };
}

type Turn = {
  readonly at: number;
  readonly isDone: (story: Story) => boolean;
  readonly act: Act;
};
/**
 * What scrolling does for a reader who has not done it, and how many steps down the page. Each step
 * starts with some time to do it oneself, and ends with some to see what came of it.
 */
const TURNS: readonly Turn[] = [
  { at: 0.42, isDone: ({ photos }) => photos > 0, act: { kind: "photo" } },
  { at: 0.72, isDone: ({ isPinned }) => isPinned, act: { kind: "pin" } },
  {
    at: 1.5,
    isDone: ({ log }) => log.length > 0,
    act: { kind: "decide", decision: "verified" },
  },
  ...[
    { at: 2.2, dollars: 250 },
    { at: 2.35, dollars: 4750 },
    { at: 2.5, dollars: 9000 },
  ].map(({ at, dollars }): Turn => ({
    at,
    isDone: ({ hasOwnBudget }) => hasOwnBudget,
    act: { kind: "budget", dollars },
  })),
];

export function play(story: Story, act: Act): Story {
  switch (act.kind) {
    case "photo":
      return { ...story, photos: story.photos + 1, isPinned: false, isOwn: true };
    case "pin":
      return story.photos ? { ...story, isPinned: true, isOwn: true } : story;
    case "decide":
      return { ...story, log: [...story.log, act.decision], isOwn: true };
    case "budget":
      return { ...story, budget: act.dollars, hasOwnBudget: true, isOwn: true };
    case "scroll":
      return scrolled(story, act.steps);
  }
}

function scrolled(story: Story, steps: number): Story {
  const turns = TURNS.filter(({ at }) => steps >= at).length;
  if (turns <= story.turns) return story;
  const { hasOwnBudget } = story;
  const next = TURNS.slice(story.turns, turns).reduce(
    (so, { isDone, act }) => (isDone(so) ? so : { ...play(so, act), hasOwnBudget }),
    story,
  );
  return { ...next, turns, isOwn: false };
}

export function reportText({ photos, isPinned }: Story): string {
  if (!photos) return "Press the shutter to try it.";
  if (!isPinned) return "Photo taken. Now drop the pin where the barrier is.";
  return "It is on the map, marked unverified until someone checks it.";
}

const REASONS: Record<Decision, string> = {
  verified: "clear in the photo",
  rejected: "already reported",
};
export const subjectOf = (report: number) => SUBJECTS[report % SUBJECTS.length]!;
export const decisionText = (log: Story["log"], index: number): string =>
  `${BARRIER_TYPE_LABELS[subjectOf(index)]}: ${log[index]!}. Reason: ${REASONS[log[index]!]}.`;
