import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BARRIER_TYPES, type Barrier } from "@/lib/barriers";
import { axeViolations } from "@/test/axe";
import { allowWebGl, SeenObserver } from "@/test/scenes";
import { CurbCutaway } from "./CurbCutaway";
import {
  applyDragDelta,
  clampPitch,
  CURB_CUTAWAY_ENTRANCE_MS,
  DEFAULT_PITCH_DEG,
  DEFAULT_YAW_DEG,
  MAX_PITCH_DEG,
  MIN_PITCH_DEG,
  ROTATE_STEP_DEG,
} from "./curb-cutaway";

const fake = vi.hoisted(() => ({
  scene: { resize: vi.fn(), setSeen: vi.fn(), dispose: vi.fn(), turn: vi.fn() },
  create: vi.fn(),
}));
vi.mock("@/components/scene/curb-scene", () => ({ createCurbScene: fake.create }));

const unverifiedBarrier: Barrier = {
  id: "ps-test-1",
  name: "Main St & 1st Ave",
  type: "missing_curb_ramp",
  severity: 4,
  state: "unverified",
  source: "project_sidewalk",
  location: { lng: -122.332, lat: 47.613 },
  locationDescription: "Northeast corner",
  reportedOn: "2026-12-01",
  description: "No curb ramp on crosswalk approach.",
  dataKind: "imported",
};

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

describe("curb-cutaway math helpers", () => {
  it("clamps pitch within safe bounds and applies drag deltas", () => {
    expect(clampPitch(-90)).toBe(MIN_PITCH_DEG);
    expect(clampPitch(20)).toBe(MAX_PITCH_DEG);
    const dragged = applyDragDelta({ yaw: DEFAULT_YAW_DEG, pitch: DEFAULT_PITCH_DEG }, 50, -20);
    expect(dragged.yaw).toBeGreaterThan(DEFAULT_YAW_DEG);
    expect(dragged.pitch).toBeGreaterThan(DEFAULT_PITCH_DEG);
  });
});

describe("CurbCutaway", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    fake.create.mockResolvedValue(fake.scene);
    vi.stubGlobal("IntersectionObserver", SeenObserver);
    allowWebGl(true);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("opens with 300 ms rise-and-fade and shows type, source, and unverified status beside it", () => {
    mockReducedMotion(false);
    render(<CurbCutaway barrier={unverifiedBarrier} />);

    const section = screen.getByTestId("curb-cutaway");
    expect(section).toHaveAttribute("data-entrance-ms", String(CURB_CUTAWAY_ENTRANCE_MS));

    const meta = screen.getByTestId("curb-cutaway-meta");
    expect(meta).toHaveTextContent("Missing curb ramp");
    expect(meta).toHaveTextContent("Project Sidewalk");
    expect(meta).toHaveTextContent("Unverified");
    expect(meta).toHaveTextContent("Not a site photo or inspection.");
  });

  it.each(BARRIER_TYPES)(
    "shows a still picture of %s, without controls, where 3D is not available",
    async (type) => {
      allowWebGl(false);
      mockReducedMotion(false);
      const { container } = render(<CurbCutaway barrier={{ ...unverifiedBarrier, type }} />);

      expect(screen.getByRole("img", { name: /^Illustrative curb cutaway for/ })).toHaveAttribute(
        "src",
        `/pictures/curb-${type}.webp`,
      );
      expect(screen.queryByRole("button")).not.toBeInTheDocument();
      expect(screen.getByTestId("curb-cutaway-stage")).not.toHaveAttribute("tabindex");
      expect(fake.create).not.toHaveBeenCalled();
      expect(await axeViolations(container)).toEqual([]);
    },
  );

  it("draws the selected barrier, and puts it away with the panel", async () => {
    mockReducedMotion(false);
    const { container, unmount } = render(<CurbCutaway barrier={unverifiedBarrier} />);

    await screen.findByRole("button", { name: "Rotate cutaway left" });
    expect(fake.create.mock.calls[0][1]).toEqual({ look: "missing_curb_ramp", isStill: false });
    expect(fake.scene.turn).toHaveBeenLastCalledWith(DEFAULT_YAW_DEG, DEFAULT_PITCH_DEG, true);
    expect(await axeViolations(container)).toEqual([]);

    unmount();
    expect(fake.scene.dispose).toHaveBeenCalledOnce();
  });

  it("rotates with buttons and resets back to default view", async () => {
    mockReducedMotion(false);
    const user = userEvent.setup();
    render(<CurbCutaway barrier={unverifiedBarrier} />);

    const stage = screen.getByTestId("curb-cutaway-stage");
    const reset = await screen.findByRole("button", { name: "Reset cutaway view" });
    expect(reset).toHaveAttribute("aria-disabled", "true");

    await user.click(screen.getByRole("button", { name: "Rotate cutaway right" }));
    expect(stage).toHaveAttribute("data-yaw", String(DEFAULT_YAW_DEG + ROTATE_STEP_DEG));
    expect(reset).toHaveAttribute("aria-disabled", "false");
    expect(fake.scene.turn).toHaveBeenLastCalledWith(
      DEFAULT_YAW_DEG + ROTATE_STEP_DEG,
      DEFAULT_PITCH_DEG,
      false,
    );

    await user.click(screen.getByRole("button", { name: "Rotate cutaway left" }));
    expect(stage).toHaveAttribute("data-yaw", String(DEFAULT_YAW_DEG));

    await user.click(screen.getByRole("button", { name: "Rotate cutaway left" }));
    expect(stage).toHaveAttribute("data-yaw", String(DEFAULT_YAW_DEG - ROTATE_STEP_DEG));

    await user.click(reset);
    expect(stage).toHaveAttribute("data-yaw", String(DEFAULT_YAW_DEG));
    expect(stage).toHaveAttribute("data-pitch", String(DEFAULT_PITCH_DEG));
    expect(reset).toHaveAttribute("aria-disabled", "true");
    expect(reset).toHaveFocus();
  });

  it("supports pointer drag for mouse and touch, plus keyboard arrows and R reset", async () => {
    mockReducedMotion(false);
    render(<CurbCutaway barrier={unverifiedBarrier} />);

    const stage = await screen.findByRole("group", { name: /^Illustrative 3D curb cutaway/ });
    fireEvent.pointerDown(stage, {
      pointerId: 1,
      pointerType: "touch",
      clientX: 100,
      clientY: 100,
    });
    fireEvent.pointerMove(stage, { pointerId: 1, pointerType: "touch", clientX: 150, clientY: 80 });
    fireEvent.pointerUp(stage, { pointerId: 1, pointerType: "touch", clientX: 150, clientY: 80 });
    expect(Number(stage.getAttribute("data-yaw"))).toBeGreaterThan(DEFAULT_YAW_DEG);

    fireEvent.keyDown(stage, { key: "r" });
    expect(stage).toHaveAttribute("data-yaw", String(DEFAULT_YAW_DEG));
    expect(stage).toHaveAttribute("data-pitch", String(DEFAULT_PITCH_DEG));

    fireEvent.keyDown(stage, { key: "ArrowRight" });
    expect(stage).toHaveAttribute("data-yaw", String(DEFAULT_YAW_DEG + ROTATE_STEP_DEG));
    fireEvent.keyDown(stage, { key: "ArrowUp" });
    expect(Number(stage.getAttribute("data-pitch"))).toBeGreaterThan(DEFAULT_PITCH_DEG);
  });

  it("opens at once and turns without easing when prefers-reduced-motion is enabled", async () => {
    mockReducedMotion(true);
    render(<CurbCutaway barrier={unverifiedBarrier} />);

    expect(screen.getByTestId("curb-cutaway")).toHaveAttribute("data-entrance-ms", "0");
    await waitFor(() =>
      expect(fake.create).toHaveBeenCalledWith(expect.anything(), {
        look: "missing_curb_ramp",
        isStill: true,
      }),
    );
  });
});
