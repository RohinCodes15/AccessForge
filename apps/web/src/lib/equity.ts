// Equity scores run from 0 to 1 (pipelines/equity): higher means a barrier in a tract with more need,
// nearer a clinic or a transit stop. The steps are fixed, so a colour means the same in every city.

/** Where each colour after the first begins. */
const STEPS = [0.35, 0.45, 0.55, 0.65] as const;

export const EQUITY_LEVELS = [
  "below 0.35",
  "0.35 to 0.45",
  "0.45 to 0.55",
  "0.55 to 0.65",
  "0.65 and up",
] as const;

/** 1 (lowest) to 5 (highest). */
export const equityLevel = (score: number) => 1 + STEPS.filter((step) => score >= step).length;
