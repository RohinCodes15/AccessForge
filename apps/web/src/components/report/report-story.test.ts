import { describe, expect, it } from "vitest";
import { repairStage } from "@/lib/repair-stage";
import { BEGINNING, goalOf, isTold, tell, type Story } from "./report-story";

const goal = (state: Parameters<typeof repairStage>[0]["state"]) =>
  goalOf(repairStage({ type: "missing_curb_ramp", state })!);

/** Everything the story shows on its way, in steps as long as a frame. */
function watch(from: Story, to: Story): readonly Story[] {
  const seen: Story[] = [from];
  while (!isTold(seen.at(-1)!, to) && seen.length < 1000) seen.push(tell(seen.at(-1)!, to, 1 / 60));
  return seen;
}

describe("the story of a report", () => {
  it("ends at what the report's status says, and never later", () => {
    for (const state of [
      "unverified",
      "confirmed",
      "repair_planned",
      "repair_completed",
      "resolved",
    ] as const) {
      const seen = watch(BEGINNING, goal(state));

      expect(seen.at(-1), state).toEqual(goal(state));
      // Anything that moves by itself for longer would need a button that stops it (WCAG 2.2.2).
      expect(seen.length / 60, state).toBeLessThan(4.7);
    }
  });

  it("lets the pin wait in the air until somebody has verified the report", () => {
    expect(goal("unverified").pin).toBe(1);
    expect(goal("confirmed").pin).toBe(2);
  });

  it("keeps the barrier while a repair is only planned", () => {
    const seen = watch(BEGINNING, goal("repair_planned"));

    expect(seen.every(({ mended }) => mended === 0)).toBe(true);
    expect(seen.at(-1)!.truck).toBe(1);
  });

  it("lights no lamp and opens no way for a repair that nobody has checked", () => {
    const seen = watch(goal("repair_planned"), goal("repair_completed"));

    expect(seen.at(-1)).toMatchObject({ mended: 1, cones: 1, truck: 0 });
    expect(seen.every(({ lamp, ride }) => lamp === 0 && ride === 0)).toBe(true);
  });

  it("opens the way only once the barrier is gone and the lamp is lit", () => {
    const seen = watch(BEGINNING, goal("resolved"));
    const riding = seen.filter(({ ride }) => ride > 0);

    expect(riding.length).toBeGreaterThan(0);
    expect(riding.every(({ mended, lamp }) => mended === 1 && lamp === 1)).toBe(true);
  });

  it("goes back when a status is taken back", () => {
    const seen = watch(goal("resolved"), goal("confirmed"));

    expect(seen.at(-1)).toEqual(goal("confirmed"));
    // The traveller does not roll through a barrier, nor a lamp shine on it.
    expect(seen.every(({ mended, lamp, ride }) => mended === 1 || lamp + ride === 0)).toBe(true);
  });
});
