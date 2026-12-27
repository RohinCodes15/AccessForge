import type { Barrier, BarrierType } from "./barriers";

/** What stands on the street at a stage of the repair: the barrier, or what takes its place. */
export type StageLook = BarrierType | "fixed_ramp" | "fixed_walk";
export type RepairStage = {
  readonly look: StageLook;
  /** The still picture of it, from scripts/pictures/curb.ts. */
  readonly picture: string;
  readonly caption: string;
  /** Who is at work: the crew has yet to start, or has left its repair for someone to check. */
  readonly crew: "coming" | "leaving" | null;
  /** Whether the barrier is stored as gone. */
  readonly isRepaired: boolean;
  /** Whether someone has checked what stands there now: the barrier, or its repair. */
  readonly isChecked: boolean;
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
      return {
        look: type,
        picture: `curb-${type}`,
        caption: "No repair is recorded.",
        crew: null,
        isRepaired: false,
        isChecked: state === "confirmed",
      };
    case "repair_planned":
      return {
        look: type,
        picture: `curb-${type}-planned`,
        caption: "A repair is planned. The barrier is still there.",
        crew: "coming",
        isRepaired: false,
        isChecked: true,
      };
    case "repair_completed":
      return {
        look: fixed,
        picture: `curb-${fixed}-check`,
        caption: "Reported as repaired. Nobody has checked it yet.",
        crew: "leaving",
        isRepaired: true,
        isChecked: false,
      };
    case "resolved":
      return {
        look: fixed,
        picture: `curb-${fixed}`,
        caption: "Repaired, and checked.",
        crew: null,
        isRepaired: true,
        isChecked: true,
      };
    default:
      return null;
  }
}
