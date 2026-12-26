import { describe, expect, it } from "vitest";
import { DOLLAR_STEP, MAX_DOLLARS } from "@/lib/city-planning";
import {
  decisionText,
  planFor,
  play,
  reportText,
  START,
  type Act,
  type Story,
} from "./how-it-works";

const after = (...acts: readonly Act[]): Story => acts.reduce(play, START);
const scrollTo = (steps: number): Act => ({ kind: "scroll", steps });
const PHOTO: Act = { kind: "photo" };
const PIN: Act = { kind: "pin" };
const verified: Act = { kind: "decide", decision: "verified" };
const rejected: Act = { kind: "decide", decision: "rejected" };
const budget = (dollars: number): Act => ({ kind: "budget", dollars });

describe("What the reader does", () => {
  it("takes a photo first and then drops its pin", () => {
    expect(after(PIN)).toEqual(START);
    expect(after(PHOTO)).toMatchObject({ photos: 1, isPinned: false });
    expect(after(PHOTO, PIN)).toMatchObject({ photos: 1, isPinned: true });
    expect(after(PHOTO, PIN, PHOTO)).toMatchObject({ photos: 2, isPinned: false });
  });

  it("says after each part of a report what comes next", () => {
    const said = [after(), after(PHOTO), after(PHOTO, PIN)].map(reportText);

    expect(said[0]).toMatch(/shutter/);
    expect(said[1]).toMatch(/drop the pin/);
    expect(said[2]).toMatch(/unverified/);
  });

  it("keeps every decision, with its report and its reason", () => {
    const { log } = after(verified, rejected, verified, rejected);

    expect(log.map((_, index) => decisionText(log, index))).toEqual([
      "Missing curb ramp: verified. Reason: clear in the photo.",
      "Broken or uneven surface: rejected. Reason: already reported.",
      "Obstruction: verified. Reason: clear in the photo.",
      "Missing curb ramp: rejected. Reason: already reported.",
    ]);
  });
});

describe("What scrolling does for someone who only reads", () => {
  it("leaves the start of each step to the reader", () => {
    expect(after(scrollTo(0.3))).toEqual(START);
    expect(after(scrollTo(1.2)).log).toEqual([]);
    expect(after(scrollTo(2.1)).budget).toBe(0);
  });

  it("does each thing as the page gets there", () => {
    expect(after(scrollTo(0.5))).toMatchObject({ photos: 1, isPinned: false });
    expect(after(scrollTo(0.5), scrollTo(0.9))).toMatchObject({ photos: 1, isPinned: true });
    expect(after(scrollTo(1.7)).log).toEqual(["verified"]);
    expect([2.3, 2.4, 2.7].map((steps) => planFor(after(scrollTo(steps)).budget).opened)).toEqual([
      1, 1, 2,
    ]);
  });

  it("does nothing twice, whichever way the page goes", () => {
    const whole = after(scrollTo(3));

    expect(play(play(whole, scrollTo(0)), scrollTo(3))).toBe(whole);
  });

  it("only finishes what the reader has begun", () => {
    const own = after(PHOTO, scrollTo(1), rejected, scrollTo(2), budget(500), scrollTo(3));

    expect(own).toMatchObject({ photos: 1, isPinned: true, log: ["rejected"], budget: 500 });
  });

  it("tells the reader's own doings from those of the scroll", () => {
    expect(after(scrollTo(0.5)).isOwn).toBe(false);
    expect(after(scrollTo(0.5), PIN).isOwn).toBe(true);
    expect(after(PHOTO, scrollTo(0.9)).isOwn).toBe(false);
  });
});

describe("What a budget pays for", () => {
  it.each([
    [0, 0, 0, /stay blocked/],
    [98, 0, 0, /stay blocked/],
    [99, 99, 1, /lifted slab costs \$99/],
    [4534, 99, 1, /lifted slab costs \$99/],
    [4535, 99, 1, /One ramp.*opens nothing.*leaves it out/],
    [8970, 99, 1, /One ramp.*opens nothing.*leaves it out/],
    [8971, 8971, 2, /Both ramps fit/],
    [10_000, 8971, 2, /Both ramps fit/],
  ])("spends the money of $%i on what opens a trip", (dollars, spent, opened, why) => {
    const plan = planFor(dollars);

    expect(plan).toMatchObject({ spent, opened });
    expect(plan.why).toMatch(why);
  });

  it("shows every plan somewhere on the slider", () => {
    const budgets = Array.from(
      { length: MAX_DOLLARS / DOLLAR_STEP + 1 },
      (_, index) => index * DOLLAR_STEP,
    );

    expect(new Set(budgets.map((dollars) => planFor(dollars).why)).size).toBe(4);
  });
});
