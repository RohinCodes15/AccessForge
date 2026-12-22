import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Plan } from "@/lib/planning-api";
import corridorPlan from "@/test/corridor-plan.json";
import { axeViolations } from "@/test/axe";
import { PlacesReconnected } from "./PlacesReconnected";

const motion = vi.hoisted(() => ({ isReduced: false }));
vi.mock("@/components/motion/use-prefers-reduced-motion", () => ({
  usePrefersReducedMotion: () => motion.isReduced,
}));

const both = corridorPlan as unknown as Plan;
/** The corridor's plan with other repairs chosen, for another modeled gain. */
const planWith = (repairs: readonly string[], gain: number): Plan => ({
  ...both,
  plans: both.plans.map((item) => ({ ...item, selected_repair_ids: repairs, delta_a: gain })),
});
const confetti = (container: HTMLElement) => container.querySelector("[data-confetti]");

beforeEach(() => {
  motion.isReduced = false;
});

describe("PlacesReconnected", () => {
  it("celebrates a plan that reconnects a place, and says the number is modeled", async () => {
    const { container } = render(<PlacesReconnected plan={both} planKey="a" />);

    expect(container).toHaveTextContent(/1\s*place reconnected/);
    expect(screen.getByText(/^Modeled:/)).toBeInTheDocument();
    expect(confetti(container)).toHaveAttribute("aria-hidden", "true");
    expect(await axeViolations(container)).toEqual([]);
  });

  it("bursts again for the next finished plan", () => {
    const { container, rerender } = render(<PlacesReconnected plan={both} planKey="a" />);
    const first = confetti(container);

    rerender(<PlacesReconnected plan={both} planKey="b" />);

    expect(confetti(container)).not.toBe(first);
  });

  it("shows zero without a celebration when nothing is reconnected", () => {
    const { container } = render(<PlacesReconnected plan={planWith([], 0)} planKey="a" />);

    expect(container).toHaveTextContent(/0\s*places reconnected/);
    expect(confetti(container)).toBeNull();
  });

  it("shows the modeled gain when it comes without a place that is sure to be in reach", () => {
    // One of two barriers in a row: it helps only if the other one is not really there.
    const { container } = render(<PlacesReconnected plan={planWith(["r0"], 4)} planKey="a" />);

    expect(container).toHaveTextContent(/\+40%\s*modeled access/);
    expect(screen.getByText(/nobody has checked these barriers/)).toBeInTheDocument();
    expect(confetti(container)).not.toBeNull();
  });

  it("shows the number with no burst when motion is reduced", () => {
    motion.isReduced = true;

    const { container } = render(<PlacesReconnected plan={both} planKey="a" />);

    expect(container).toHaveTextContent(/1\s*place reconnected/);
    expect(confetti(container)).toBeNull();
  });
});
