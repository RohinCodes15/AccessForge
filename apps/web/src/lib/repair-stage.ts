import type { Barrier, BarrierType } from "./barriers";

/** What stands on the street at a stage of the repair: the barrier, or what takes its place. */
export type StageLook = BarrierType | "fixed_ramp" | "fixed_walk";
export type RepairStage = {
  readonly look: StageLook;
  /** The still picture of it, from scripts/pictures/curb.ts. */
  readonly picture: string;
  readonly caption: string;
};

/**
 * How far the repair of a barrier has come, and never further than its stored status says. Null
 * where the status says nothing about a barrier on the street.
 */
export function repairStage({ type, state }: Pick<Barrier, "type" | "state">): RepairStage | null {
  const fixed = type === "missing_curb_ramp" ? "fixed_ramp" : "fixed_walk";
  switch (state) {
    case "unverified":
    case "confirmed":
      return { look: type, picture: `curb-${type}`, caption: "No repair is recorded." };
    case "repair_planned":
      return {
        look: type,
        picture: `curb-${type}-planned`,
        caption: "A repair is planned. The barrier is still there.",
      };
    case "repair_completed":
      return {
        look: fixed,
        picture: `curb-${fixed}-check`,
        caption: "Reported as repaired. Nobody has checked it yet.",
      };
    case "resolved":
      return { look: fixed, picture: `curb-${fixed}`, caption: "Repaired, and checked." };
    default:
      return null;
  }
}
