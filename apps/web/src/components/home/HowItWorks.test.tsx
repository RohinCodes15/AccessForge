import { act, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { HowItWorks } from "./HowItWorks";

// The section without its 3D street, as everyone without a graphics chip gets it. What it tells the
// 3D street is checked in scene/live-scenes.test.tsx, and how it stops the page in e2e/.

const button = (name: string | RegExp) => screen.getByRole("button", { name });
const steps = () => within(screen.getByRole("list", { name: "Steps" })).getAllByRole("button");
const current = () => steps().findIndex((step) => step.getAttribute("aria-current") === "step");
const setTallWindow = (isTall: boolean) =>
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: isTall && query.includes("min-height"),
    addEventListener: () => {},
    removeEventListener: () => {},
  }));

beforeEach(() => {
  setTallWindow(true);
  vi.stubGlobal("scrollBy", vi.fn());
});
afterEach(() => vi.unstubAllGlobals());

describe("HowItWorks", () => {
  it("explains all three steps, each with its own page to go to", () => {
    render(<HowItWorks />);

    const headings = screen.getAllByRole("heading", { level: 3 });
    expect(headings.map(({ textContent }) => textContent)).toEqual(["Report", "Verify", "Plan"]);
    expect(
      ["Report a barrier", "See the verification queue", "Open the repair planner"].map((name) =>
        screen.getByRole("link", { name }).getAttribute("href"),
      ),
    ).toEqual(["/report", "/verify", "/planner"]);
    expect(screen.getByText(/A made-up example/)).toHaveTextContent(/Nothing you do here is sent/);
  });

  it("takes a photo, drops its pin and then offers the next step", async () => {
    const user = userEvent.setup();
    const { container } = render(<HowItWorks />);
    expect(screen.getByText(/Press the shutter/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Next/ })).not.toBeInTheDocument();

    await user.click(button("Take the photo"));
    expect(screen.getByText(/Now drop the pin/)).toBeInTheDocument();
    expect(container.querySelector(".af-drop")).not.toBeInTheDocument();

    await user.click(button("Drop the pin"));
    expect(screen.getByText(/marked unverified until someone checks it/)).toBeInTheDocument();
    expect(container.querySelector(".af-drop")).toBeInTheDocument();
    expect(button("Take another photo")).toBeInTheDocument();
    expect(button("Next: Verify")).toBeInTheDocument();
  });

  it("logs each decision and stamps the picture with it", async () => {
    const user = userEvent.setup();
    const { container } = render(<HowItWorks />);

    await user.click(button("Verify report"));
    expect(screen.getByText(/Missing curb ramp: verified/)).toBeInTheDocument();
    expect(container.querySelector(".af-stamp")).toHaveClass("stroke-success");

    await user.click(button("Reject report"));
    const lines = screen.getAllByText(/Reason:/).map(({ textContent }) => textContent);
    expect(lines).toEqual([
      "Broken or uneven surface: rejected. Reason: already reported.",
      "Missing curb ramp: verified. Reason: clear in the photo.",
    ]);
    expect(container.querySelector(".af-stamp")).toHaveClass("stroke-blocked");
    expect(button("Next: Plan")).toBeInTheDocument();
  });

  it("moves the lamp from the finished work to the next step", async () => {
    const user = userEvent.setup();
    render(<HowItWorks />);
    const lit = (name: string) =>
      [
        ...screen
          .getByRole("heading", { name })
          .closest("li")!
          .querySelectorAll(".af-button-primary"),
      ].map(({ textContent }) => textContent);
    expect([lit("Report"), lit("Verify")]).toEqual([["Take the photo"], ["Verify report"]]);

    await user.click(button("Take the photo"));
    expect(lit("Report")).toEqual(["Drop the pin"]);
    await user.click(button("Drop the pin"));
    await user.click(button("Verify report"));

    expect([lit("Report"), lit("Verify")]).toEqual([["Next: Verify"], ["Next: Plan"]]);
  });

  it("beckons again each time someone goes on with a finished step", async () => {
    const user = userEvent.setup();
    render(<HowItWorks />);
    await user.click(button("Verify report"));
    const next = button("Next: Plan");
    const rings = next.querySelector(".af-beckon");

    await user.click(button("Verify report"));

    expect(button("Next: Plan")).toBe(next);
    expect(next.querySelector(".af-beckon")).toBeInTheDocument();
    expect(next.querySelector(".af-beckon")).not.toBe(rings);
  });

  it("spends the budget on the repairs that open the most trips", () => {
    render(<HowItWorks />);
    const slider = screen.getByRole("slider", { name: "Repair budget" });
    const said = () => document.getElementById(slider.getAttribute("aria-describedby")!);

    const seen = ["100", "4600", "9000"].map((value) => {
      fireEvent.change(slider, { target: { value } });
      return said()!.textContent;
    });

    expect(seen).toEqual([
      expect.stringMatching(/^\$99 spent, 1 of 2 trips open.*the park/),
      expect.stringMatching(/^\$99 spent, 1 of 2 trips open.*Alone it opens nothing/),
      expect.stringMatching(/^\$8,971 spent, 2 of 2 trips open.*the library/),
    ]);
    expect(slider).toHaveAttribute("aria-valuetext", "$9,000, 2 of 2 trips open");
  });

  it("reads out what the reader did, and nothing before that", async () => {
    const user = userEvent.setup();
    render(<HowItWorks />);
    const region = () => screen.getByText(/shutter|drop the pin/).parentElement;
    expect(region()).toHaveAttribute("aria-live", "off");

    await user.click(button("Take the photo"));

    expect(region()).toHaveAttribute("aria-live", "polite");
  });

  it("goes to a step that is pressed", async () => {
    const user = userEvent.setup();
    render(<HowItWorks />);
    expect(current()).toBe(0);

    await user.click(steps()[2]!);

    expect(current()).toBe(2);
    expect(window.scrollBy).toHaveBeenCalledWith(expect.objectContaining({ behavior: "instant" }));
  });

  it("takes the keyboard along to the next step", async () => {
    const user = userEvent.setup();
    render(<HowItWorks />);
    await user.click(button("Verify report"));

    button("Next: Plan").focus();
    await user.keyboard("{Enter}");

    expect(screen.getByRole("heading", { name: "Plan" })).toHaveFocus();
    expect(current()).toBe(2);
    await user.tab();
    expect(screen.getByRole("slider", { name: "Repair budget" })).toHaveFocus();
  });

  it("brings on the step that someone tabs into", () => {
    render(<HowItWorks />);

    act(() => button("Verify report").focus());
    expect(current()).toBe(1);

    act(() => button("Take the photo").focus());
    expect(current()).toBe(0);
  });

  it("leaves the page alone where all steps stand side by side", () => {
    setTallWindow(false);
    const { container } = render(<HowItWorks />);

    act(() => button("Verify report").focus());

    expect(window.scrollBy).not.toHaveBeenCalled();
    expect(container.querySelector("[data-paced]")).not.toBeInTheDocument();
  });
});
