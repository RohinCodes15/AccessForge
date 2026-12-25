import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Lifecycle } from "./Lifecycle";
import {
  clampStageIndex,
  LIFECYCLE_STEPS,
  resolveStoredStageIndex,
  TOKEN_MOVE_DURATION_MS,
  tokenTrackPercent,
} from "./lifecycle-token";

function mockReducedMotion(matches: boolean) {
  vi.stubGlobal(
    "matchMedia",
    vi.fn().mockImplementation((query: string) => ({
      matches: query === "(prefers-reduced-motion: reduce)" ? matches : false,
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  );
}

describe("lifecycle-token helpers", () => {
  it("resolves stored stages and never clamps beyond the stored index", () => {
    expect(resolveStoredStageIndex("unverified")).toBe(0);
    expect(resolveStoredStageIndex("confirmed")).toBe(1);
    expect(resolveStoredStageIndex("repair_planned")).toBe(2);
    expect(resolveStoredStageIndex("resolved")).toBe(4);
    expect(resolveStoredStageIndex("rejected")).toBe(0);
    expect(resolveStoredStageIndex(undefined)).toBe(-1);

    expect(clampStageIndex(4, 1)).toBe(1);
    expect(clampStageIndex(-2, 2)).toBe(0);
    expect(tokenTrackPercent(0, LIFECYCLE_STEPS.length)).toBe(10);
    expect(tokenTrackPercent(4, LIFECYCLE_STEPS.length)).toBe(90);
  });
});

describe("Lifecycle 3D verification token strip", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("moves the 3D token to the stored stage in 400 ms and keeps all stage text visible", () => {
    mockReducedMotion(false);
    render(<Lifecycle current="repair_planned" />);

    const token = screen.getByTestId("verification-token");
    expect(token).toHaveAttribute("data-stage-index", "2");
    expect(token).toHaveAttribute("data-stored-stage", "repair_planned");
    expect(token).toHaveAttribute("data-duration-ms", String(TOKEN_MOVE_DURATION_MS));

    for (const label of ["Pending", "Verified", "Repair planned", "Repair completed", "Resolved"]) {
      expect(screen.getByText(label)).toBeVisible();
    }
  });

  it("never moves past the stored stage via keyboard or button click", async () => {
    mockReducedMotion(false);
    const user = userEvent.setup();
    render(<Lifecycle current="confirmed" />);

    const group = screen.getByRole("group", { name: /Verification progress/i });
    const token = screen.getByTestId("verification-token");
    expect(token).toHaveAttribute("data-stage-index", "1");

    // Attempting to step forward via keyboard stays clamped at stored stage (1).
    fireEvent.keyDown(group, { key: "ArrowRight" });
    expect(token).toHaveAttribute("data-stage-index", "1");
    fireEvent.keyDown(group, { key: "End" });
    expect(token).toHaveAttribute("data-stage-index", "1");

    // Inspecting an earlier stage works, and locked future stages are disabled.
    fireEvent.keyDown(group, { key: "ArrowLeft" });
    expect(token).toHaveAttribute("data-stage-index", "0");

    const futureButton = screen.getByRole("button", { name: /Resolved \(not reached\)/i });
    expect(futureButton).toBeDisabled();
    await user.click(futureButton);
    expect(token).toHaveAttribute("data-stage-index", "0");

    await user.click(screen.getByRole("button", { name: /Verified \(stored stage\)/i }));
    expect(token).toHaveAttribute("data-stage-index", "1");
  });

  it("keeps rejected records at stage 0 and respects prefers-reduced-motion", () => {
    mockReducedMotion(true);
    render(<Lifecycle current="rejected" />);

    const token = screen.getByTestId("verification-token");
    expect(token).toHaveAttribute("data-stage-index", "0");
    expect(token).toHaveAttribute("data-duration-ms", "0");
    expect(screen.getByTestId("rejected-stage-note")).toBeVisible();
  });
});
