import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { savedPlan, type SavedPlans } from "@/lib/saved-plans";
import { axeViolations } from "@/test/axe";
import { planFor } from "@/test/city-plan";
import { RISE_MS, SETTLE_MS } from "./play-repairs";
import { RepairIntersection } from "./RepairIntersection";

const motion = vi.hoisted(() => ({ isReduced: false }));
vi.mock("@/components/motion/use-prefers-reduced-motion", () => ({
  usePrefersReducedMotion: () => motion.isReduced,
}));
const seattle = JSON.parse(readFileSync("public/plans/seattle.json", "utf8")) as SavedPlans;

/** Every start and stop of an animation, in the order they happened. */
let log: string[] = [];
const animate = vi.fn<Element["animate"]>(function (this: Element) {
  const part = this.getAttribute("data-part");
  log.push(`play ${part}`);
  return { cancel: () => log.push(`cancel ${part}`) } as unknown as Animation;
});
const original = Element.prototype.animate;

beforeEach(() => {
  log = [];
  motion.isReduced = false;
  animate.mockClear();
  Element.prototype.animate = animate;
});
afterEach(() => {
  Element.prototype.animate = original;
});

const markers = () => screen.queryAllByRole("button", { name: /^Details of Repair/ });
const opacities = (container: HTMLElement) =>
  [...container.querySelectorAll('[data-part="barrier"]')].map((part) =>
    part.getAttribute("opacity"),
  );

describe("RepairIntersection", () => {
  it("counts and draws the repairs of the result", async () => {
    const { container, rerender } = render(<RepairIntersection plan={planFor(10_000)} />);
    expect(screen.getByText("2 of 2 possible repairs selected (modeled)")).toBeInTheDocument();
    expect(markers()).toHaveLength(2);
    expect(await axeViolations(container)).toEqual([]);

    rerender(<RepairIntersection plan={planFor(5000)} />);

    expect(screen.getByText("1 of 2 possible repairs selected (modeled)")).toBeInTheDocument();
    expect(markers()).toHaveLength(1);
  });

  it("raises each selected repair for 350 ms, swaps it in, and settles it for 150 ms", () => {
    render(<RepairIntersection plan={planFor(5000)} />);

    expect([RISE_MS, SETTLE_MS]).toEqual([350, 150]);
    expect(log).toEqual(["play repair", "play barrier"]);
    for (const [frames, duration] of animate.mock.calls) {
      expect(duration).toBe(500);
      expect((frames as Keyframe[])[1]).toMatchObject({ offset: 0.7 });
    }
  });

  it("stops the old result's repairs before it starts the new ones", () => {
    const { rerender } = render(<RepairIntersection plan={planFor(5000)} />);
    log = [];

    rerender(<RepairIntersection plan={planFor(5250)} />);

    expect(log).toEqual(["cancel repair", "cancel barrier", "play repair", "play barrier"]);
  });

  it("does not play again when the page only draws the same result again", () => {
    const { rerender } = render(<RepairIntersection plan={planFor(5000)} />);
    log = [];

    rerender(<RepairIntersection plan={planFor(5000)} />);

    expect(log).toEqual([]);
  });

  it("leaves the street alone and says why when nothing is selected", () => {
    const { container } = render(<RepairIntersection plan={planFor(1000)} />);

    expect(log).toEqual([]);
    expect(container.querySelector("[data-repair]")).toBeNull();
    expect(screen.queryByRole("radio")).not.toBeInTheDocument();
    expect(screen.getByText(/^0 of 2/)).toBeInTheDocument();
    expect(screen.getByText(/Nothing changes at this intersection\. The cheapest/)).toBeVisible();
  });

  it("switches between before and after at once, and shows a new result as after", async () => {
    const { container, rerender } = render(<RepairIntersection plan={planFor(5000)} />);
    expect(opacities(container)).toEqual(["0"]);
    log = [];

    await userEvent.click(screen.getByRole("radio", { name: "Before" }));
    expect(opacities(container)).toEqual(["1"]);
    expect(log).toEqual(["cancel repair", "cancel barrier"]);

    rerender(<RepairIntersection plan={planFor(10_000)} />);
    expect(screen.getByRole("radio", { name: "After" })).toBeChecked();
    expect(opacities(container)).toEqual(["0", "0"]);
  });

  it("shows only the final state when motion is reduced", () => {
    motion.isReduced = true;

    const { container } = render(<RepairIntersection plan={planFor(10_000)} />);

    expect(log).toEqual([]);
    expect(opacities(container)).toEqual(["0", "0"]);
  });

  it("tells a repair's cost, type and price source from the keyboard", async () => {
    render(<RepairIntersection plan={savedPlan(seattle, 1000)} />);
    const [marker] = markers();

    marker!.focus();
    await userEvent.keyboard("{Enter}");

    expect(marker).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText(/^Obstruction/)).toBeInTheDocument();
    expect(screen.getByText(/^\$170/)).toBeInTheDocument();
    expect(screen.getByRole("link")).toHaveAttribute("href", expect.stringMatching(/^https:/));

    await userEvent.keyboard(" ");
    expect(marker).toHaveAttribute("aria-pressed", "false");
    expect(screen.queryByText(/^Obstruction/)).not.toBeInTheDocument();
  });

  it("shows a ramp for a missing ramp, and a clear sidewalk for something in the way", () => {
    const looks = (container: HTMLElement) => [
      ...new Set(
        [...container.querySelectorAll("[data-repair]")].map((repair) =>
          [
            repair.getAttribute("data-repair"),
            ...[...repair.querySelectorAll("[data-look]")].map((look) =>
              look.getAttribute("data-look"),
            ),
          ].join(" "),
        ),
      ),
    ];

    const { container } = render(<RepairIntersection plan={savedPlan(seattle, 50_000)} />);

    expect(looks(container).toSorted()).toEqual([
      "missing_curb_ramp curb ramp",
      "obstruction obstacle slab",
    ]);
  });

  it("does not make up a price source", async () => {
    render(<RepairIntersection plan={planFor(5000)} />);

    await userEvent.click(markers()[0]!);

    expect(screen.getByText("Not listed for this repair")).toBeInTheDocument();
  });
});
