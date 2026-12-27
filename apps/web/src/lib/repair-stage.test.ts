import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { BARRIER_TYPES, VERIFICATION_STATES } from "./barriers";
import { repairStage } from "./repair-stage";

describe("repairStage", () => {
  it("keeps the barrier in the picture until its repair is stored as completed", () => {
    for (const state of ["unverified", "confirmed", "repair_planned"] as const)
      expect(repairStage({ type: "obstruction", state })!.look).toBe("obstruction");
  });

  it("shows a repair nobody has checked apart from one that was checked", () => {
    const completed = repairStage({ type: "missing_curb_ramp", state: "repair_completed" })!;
    const resolved = repairStage({ type: "missing_curb_ramp", state: "resolved" })!;

    expect([completed.look, resolved.look]).toEqual(["fixed_ramp", "fixed_ramp"]);
    expect(completed.picture).not.toBe(resolved.picture);
    expect(completed.caption).toMatch(/Nobody has checked/);
  });

  it("tells who is at work, and calls a barrier repaired only once that is stored", () => {
    const of = (state: Parameters<typeof repairStage>[0]["state"]) => {
      const { crew, isRepaired } = repairStage({ type: "steep_slope", state })!;
      return [crew, isRepaired];
    };
    expect(of("confirmed")).toEqual([null, false]);
    expect(of("repair_planned")).toEqual(["coming", false]);
    expect(of("repair_completed")).toEqual(["leaving", true]);
    expect(of("resolved")).toEqual([null, true]);
  });

  it("shows nothing for a rejected report or an unknown status", () => {
    expect(repairStage({ type: "obstruction", state: "rejected" })).toBeNull();
    expect(repairStage({ type: "obstruction", state: "unknown" })).toBeNull();
  });

  it("has a picture for every kind and stage", () => {
    const pictures = BARRIER_TYPES.flatMap((type) =>
      VERIFICATION_STATES.flatMap((state) => repairStage({ type, state })?.picture ?? []),
    );
    for (const picture of pictures)
      expect(existsSync(`public/pictures/${picture}.webp`), picture).toBe(true);
  });
});
