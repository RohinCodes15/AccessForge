import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { axeViolations } from "@/test/axe";
import { allowWebGl, SeenObserver } from "@/test/scenes";
import { NominateTrip } from "./NominateTrip";
import {
  LANDMARK_TYPES,
  LIFT_DURATION_MS,
  LIFT_PX,
  ROUTE_DRAW_DURATION_MS,
  TripStreet,
} from "./TripStreet";

let reducedMotion = false;
vi.mock("@/components/motion/use-prefers-reduced-motion", () => ({
  usePrefersReducedMotion: () => reducedMotion,
}));

const fake = vi.hoisted(() => ({
  scene: {
    resize: vi.fn(),
    setSeen: vi.fn(),
    dispose: vi.fn(),
    setTrip: vi.fn(),
    lean: vi.fn(),
    leave: vi.fn(),
  },
  create: vi.fn(),
}));
vi.mock("@/components/scene/side-scene", () => ({ createSideScene: fake.create }));

const landmarks = [
  { key: "osm:node/11", name: "Station" },
  { key: "osm:way/22", name: "Library" },
];

afterEach(() => {
  reducedMotion = false;
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

async function pick(user: ReturnType<typeof userEvent.setup>, label: string, name: string) {
  const input = screen.getByRole("combobox", { name: label });
  await user.clear(input);
  await user.type(input, name);
  await user.click(
    within(screen.getByRole("listbox", { name: label })).getByRole("option", { name }),
  );
}

describe("TripStreet nomination banner", () => {
  it("keeps the flat street and loads no scene where 3D is not available", () => {
    vi.stubGlobal("IntersectionObserver", SeenObserver);
    allowWebGl(false);

    const { container } = render(<TripStreet hasStart hasEnd purpose="education" />);

    expect(container.querySelector("canvas")).toHaveAttribute("data-street", "drawing");
    expect(container.querySelector("svg")!.closest(".hidden")).toBeNull();
    expect(fake.create).not.toHaveBeenCalled();
  });

  it("swaps in the 3D street, tells it every choice and keeps the buttons usable", async () => {
    vi.stubGlobal("IntersectionObserver", SeenObserver);
    allowWebGl(true);
    fake.create.mockResolvedValue(fake.scene);
    const banner = (purpose: "" | "education") => (
      <TripStreet hasStart hasEnd={false} purpose={purpose} onSelectPurpose={vi.fn()} />
    );

    const { container, rerender } = render(banner(""));
    await waitFor(() =>
      expect(container.querySelector("canvas")).toHaveAttribute("data-street", "moving"),
    );
    expect(fake.scene.setTrip).toHaveBeenLastCalledWith(0, { start: true, end: false, lamps: 1 });

    rerender(banner("education"));
    expect(fake.scene.setTrip).toHaveBeenLastCalledWith(0.5, {
      start: true,
      end: false,
      lamps: 3,
    });
    expect(screen.getByRole("button", { name: "School or library" })).toBeVisible();
    expect(await axeViolations(container)).toEqual([]);
  });

  it("renders all landmark types with visible names in text and no axe violations", async () => {
    const { container } = render(
      <TripStreet hasStart={false} hasEnd={false} purpose="" onSelectPurpose={vi.fn()} />,
    );

    const group = screen.getByRole("group", { name: "Landmark types" });
    for (const { name } of LANDMARK_TYPES) {
      const button = within(group).getByRole("button", { name });
      expect(button).toBeVisible();
      expect(button).toHaveAttribute("aria-pressed", "false");
      expect(button).toHaveAttribute("data-lifted", "false");
    }

    expect(await axeViolations(container)).toEqual([]);
  });

  it("lifts the chosen landmark type and reverses the previously lifted one", () => {
    const { rerender } = render(
      <TripStreet hasStart={false} hasEnd={false} purpose="education" onSelectPurpose={vi.fn()} />,
    );

    const education = screen.getByRole("button", { name: "School or library" });
    const transit = screen.getByRole("button", { name: "Public transit" });
    expect(education).toHaveAttribute("data-lifted", "true");
    expect(education).toHaveAttribute("aria-pressed", "true");
    expect(transit).toHaveAttribute("data-lifted", "false");

    rerender(
      <TripStreet
        hasStart={false}
        hasEnd={false}
        purpose="public_transit"
        onSelectPurpose={vi.fn()}
      />,
    );

    expect(transit).toHaveAttribute("data-lifted", "true");
    expect(transit).toHaveAttribute("aria-pressed", "true");
    expect(education).toHaveAttribute("data-lifted", "false");
    expect(education).toHaveAttribute("data-reversed", "true");
  });

  it("draws a dashed A–B line labeled illustrative only when both endpoints are set", async () => {
    const user = userEvent.setup();
    render(<NominateTrip landmarks={landmarks} onSaved={vi.fn()} />);

    expect(screen.queryByTestId("illustrative-route")).toBeNull();

    await pick(user, "Start landmark", "Station");
    expect(screen.queryByTestId("illustrative-route")).toBeNull();

    // Same start and end must not draw the line.
    await pick(user, "End landmark", "Station");
    expect(screen.queryByTestId("illustrative-route")).toBeNull();

    await pick(user, "End landmark", "Library");
    const route = screen.getByTestId("illustrative-route");
    expect(route).toBeVisible();
    expect(screen.getByTestId("illustrative-route-label")).toHaveTextContent("Illustrative");
    expect(screen.getByTestId("illustrative-route-line")).toHaveAttribute(
      "stroke-dasharray",
      "8 6",
    );
    expect(
      screen.getByRole("img", {
        name: "Illustrative dashed A to B line from A: Station to B: Library",
      }),
    ).toBeVisible();
    expect(within(route).getByText("Station")).toBeVisible();
    expect(within(route).getByText("Library")).toBeVisible();
  });

  it("updates the form via click, touch, and keyboard, and syncs back from the form", async () => {
    const user = userEvent.setup();
    render(<NominateTrip landmarks={landmarks} onSaved={vi.fn()} />);

    const group = screen.getByRole("group", { name: "Landmark types" });

    // Click updates the form radio and lifts the landmark.
    const transitBtn = within(group).getByRole("button", { name: "Public transit" });
    await user.click(transitBtn);
    expect(screen.getByRole("radio", { name: "Connect to public transit" })).toBeChecked();
    expect(transitBtn).toHaveAttribute("data-lifted", "true");

    // Touch tap updates the form and reverses the old landmark.
    const parkBtn = within(group).getByRole("button", { name: "Park or rec center" });
    fireEvent.touchStart(parkBtn);
    fireEvent.touchEnd(parkBtn);
    fireEvent.click(parkBtn);
    expect(screen.getByRole("radio", { name: "Visit a park or recreation center" })).toBeChecked();
    expect(parkBtn).toHaveAttribute("data-lifted", "true");
    expect(transitBtn).toHaveAttribute("data-lifted", "false");
    expect(transitBtn).toHaveAttribute("data-reversed", "true");

    // Keyboard activation (Enter / ArrowRight) updates the form.
    parkBtn.focus();
    await user.keyboard("{ArrowRight}");
    const communityBtn = within(group).getByRole("button", { name: "Community" });
    expect(communityBtn).toHaveFocus();
    expect(screen.getByRole("radio", { name: "Take part in community activities" })).toBeChecked();
    expect(communityBtn).toHaveAttribute("data-lifted", "true");
    expect(parkBtn).toHaveAttribute("data-reversed", "true");

    const servicesBtn = within(group).getByRole("button", { name: "Essential services" });
    servicesBtn.focus();
    await user.keyboard("{Enter}");
    expect(screen.getByRole("radio", { name: "Reach essential services" })).toBeChecked();
    expect(servicesBtn).toHaveAttribute("data-lifted", "true");

    // Selecting a radio in the form lifts the corresponding banner landmark.
    await user.click(screen.getByRole("radio", { name: "Reach a school or library" }));
    expect(within(group).getByRole("button", { name: "School or library" })).toHaveAttribute(
      "data-lifted",
      "true",
    );
    expect(servicesBtn).toHaveAttribute("data-lifted", "false");
    expect(servicesBtn).toHaveAttribute("data-reversed", "true");
  });

  it("respects prefers-reduced-motion on both the landmark lift and illustrative route draw", () => {
    reducedMotion = true;
    render(
      <TripStreet
        hasStart
        hasEnd
        startName="Station"
        endName="Library"
        purpose="education"
        onSelectPurpose={vi.fn()}
      />,
    );

    const education = screen.getByRole("button", { name: "School or library" });
    expect(education).toHaveAttribute("data-lifted", "true");
    expect(education).toHaveAttribute("data-reduced-motion", "true");
    expect(screen.getByTestId("illustrative-route-reveal")).toHaveAttribute(
      "data-reduced-motion",
      "true",
    );
  });

  it("defines exact 12 px / 250 ms lift, 400 ms draw, and reduced-motion rules in CSS", () => {
    const css = readFileSync(resolve(__dirname, "trip-street.module.css"), "utf8");
    expect(LIFT_PX).toBe(12);
    expect(LIFT_DURATION_MS).toBe(250);
    expect(ROUTE_DRAW_DURATION_MS).toBe(400);
    expect(css).toContain("translateY(-12px)");
    expect(css).toContain("250ms");
    expect(css).toContain("400ms");
    expect(css).toContain("@media (prefers-reduced-motion: reduce)");
  });
});
