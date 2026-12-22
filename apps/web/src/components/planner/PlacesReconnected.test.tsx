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

const { network } = corridorPlan as unknown as Plan;
const BOTH = network.repairs.map(({ id }) => id);
const confetti = (container: HTMLElement) => container.querySelector("[data-confetti]");

beforeEach(() => {
  motion.isReduced = false;
});

describe("PlacesReconnected", () => {
  it("celebrates a plan that reconnects a place, and says the number is modeled", async () => {
    const { container } = render(
      <PlacesReconnected network={network} repairIds={BOTH} planKey="a" />,
    );

    expect(container).toHaveTextContent(/1\s*place reconnected/);
    expect(screen.getByText(/^Modeled:/)).toBeInTheDocument();
    expect(confetti(container)).toHaveAttribute("aria-hidden", "true");
    expect(await axeViolations(container)).toEqual([]);
  });

  it("bursts again for the next finished plan", () => {
    const { container, rerender } = render(
      <PlacesReconnected network={network} repairIds={BOTH} planKey="a" />,
    );
    const first = confetti(container);

    rerender(<PlacesReconnected network={network} repairIds={BOTH} planKey="b" />);

    expect(confetti(container)).not.toBe(first);
  });

  it("shows zero without a celebration when nothing is reconnected", () => {
    const { container } = render(
      <PlacesReconnected network={network} repairIds={[]} planKey="a" />,
    );

    expect(container).toHaveTextContent(/0\s*places reconnected/);
    expect(confetti(container)).toBeNull();
  });

  it("shows the number with no burst when motion is reduced", () => {
    motion.isReduced = true;

    const { container } = render(
      <PlacesReconnected network={network} repairIds={BOTH} planKey="a" />,
    );

    expect(container).toHaveTextContent(/1\s*place reconnected/);
    expect(confetti(container)).toBeNull();
  });
});
