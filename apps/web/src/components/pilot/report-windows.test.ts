import { describe, expect, it } from "vitest";
import { panes } from "@/components/home/iso";
import { HOUSE } from "@/components/scene/house-plan";
import { occupantsOf, reportsPerWindow, WINDOW_COUNT, windowsCaption } from "./report-windows";

const counts = { verified: 2, pending: 1, underway: 0, resolved: 1 };

describe("the windows of the apartment house", () => {
  it("gives each report a window of its own", () => {
    const occupants = occupantsOf(counts, 4);

    expect(occupants.map(({ group }) => group)).toEqual([
      "verified",
      "verified",
      "pending",
      "resolved",
    ]);
    expect(new Set(occupants.map(({ window }) => window)).size).toBe(4);
  });

  it("lights nothing when nobody has reported", () => {
    const none = { verified: 0, pending: 0, underway: 0, resolved: 0 };

    expect(occupantsOf(none, 0)).toEqual([]);
    expect(windowsCaption(0)).toBe("Every window is waiting for a report.");
  });

  it("shares windows once there are more reports than windows, and says so", () => {
    const occupants = occupantsOf({ ...counts, verified: 100 }, 102);

    expect(reportsPerWindow(102)).toBe(2);
    expect(occupants.length).toBeLessThanOrEqual(WINDOW_COUNT);
    expect(windowsCaption(102)).toContain("up to 2 reports");
  });

  it("has as many windows in 3D as in the flat picture", () => {
    expect(panes(HOUSE)).toHaveLength(WINDOW_COUNT);
  });
});
