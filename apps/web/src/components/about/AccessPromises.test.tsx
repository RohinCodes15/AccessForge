import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";
import { AccessPromises } from "./AccessPromises";
import { play, START } from "./promise-state";

const device = vi.hoisted(() => ({ isStill: false }));
vi.mock("@/components/motion/use-prefers-reduced-motion", () => ({
  usePrefersReducedMotion: () => device.isStill,
}));
beforeEach(() => {
  device.isStill = false;
});

it("keeps all five promises in the page as one list", () => {
  render(<AccessPromises />);

  for (const promise of [
    "Every map, diagram, and chart has an equivalent list or table.",
    "The site works with a keyboard, with a visible focus indicator.",
    "Color is never the only way we show meaning.",
    "We respect your reduced-motion setting.",
    "Form errors are written out and announced to screen readers.",
  ])
    expect(screen.getByText(promise).closest("li")).toBeInTheDocument();
});

it("takes the reader to the empty field and describes what is wrong with it", async () => {
  const user = userEvent.setup();
  render(<AccessPromises />);
  const field = screen.getByRole("textbox", { name: "What is in the way?" });
  expect(field).not.toHaveAccessibleDescription();

  await user.click(screen.getByRole("button", { name: "Send the example" }));

  expect(field).toHaveFocus();
  expect(field).toBeInvalid();
  expect(field).toHaveAccessibleDescription("Describe the barrier.");
  // Enter in the field does not move the focus, so the message has to speak for itself.
  expect(screen.getByText("Describe the barrier.").closest("[aria-live=polite]")).not.toBeNull();

  await user.type(field, "A parked scooter{Enter}");

  expect(field).toBeValid();
  expect(screen.getByRole("status")).toHaveTextContent("No errors.");
});

it("offers no motion to a device that asks for less", () => {
  device.isStill = true;

  render(<AccessPromises />);

  expect(
    screen.getByText("Your device asks for less motion, so nothing here moves."),
  ).toBeInTheDocument();
  expect(screen.queryByRole("switch", { name: /less motion/ })).not.toBeInTheDocument();
});

it("moves the ring on from the last house to the first", () => {
  const tabs = (count: number) =>
    Array.from({ length: count }).reduce<typeof START>((now) => play(now, { kind: "tab" }), START);

  expect(tabs(1).focused).toBe(0);
  expect(tabs(3).focused).toBe(2);
  expect(tabs(4).focused).toBe(0);
});

it("chooses a barrier, and none when it is chosen again", () => {
  const once = play(START, { kind: "choose", index: 1 });

  expect(once.chosen).toBe(1);
  expect(play(once, { kind: "choose", index: 1 }).chosen).toBeNull();
});
