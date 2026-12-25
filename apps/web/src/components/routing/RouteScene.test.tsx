import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";
import type { Network } from "@/lib/planning-api";
import type { RouteAnalysis } from "@/lib/routing-api";
import { axeViolations } from "@/test/axe";
import corridorPlan from "@/test/corridor-plan.json";
import corridorRoute from "@/test/corridor-route.json";
import { allowWebGl, SeenObserver } from "@/test/scenes";
import { RouteCutaway } from "./RouteCutaway";
import { RouteScene } from "./RouteScene";

const fake = vi.hoisted(() => ({
  scene: { resize: vi.fn(), setSeen: vi.fn(), dispose: vi.fn(), show: vi.fn() },
  create: vi.fn(),
}));
vi.mock("@/components/scene/route-scene", () => ({ createRouteScene: fake.create }));

const network = corridorPlan.network as unknown as Network;
const analysis = corridorRoute as unknown as RouteAnalysis;

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it("tells the 3D street which view to show and plays the trip from its start", async () => {
  vi.stubGlobal("IntersectionObserver", SeenObserver);
  allowWebGl(true);
  fake.create.mockResolvedValue(fake.scene);
  const user = userEvent.setup();

  const { container } = render(<RouteScene analysis={analysis} network={network} />);
  await waitFor(() =>
    expect(container.querySelector("canvas")).toHaveAttribute("data-street", "moving"),
  );
  expect(fake.scene.show).toHaveBeenLastCalledWith("after", expect.any(Number));

  await user.click(screen.getByRole("radio", { name: "Before repairs" }));
  expect(fake.scene.show).toHaveBeenLastCalledWith("before", 0);
  await user.click(screen.getByRole("radio", { name: "After repairs" }));
  await user.click(screen.getByRole("button", { name: "Play the trip again" }));
  expect(fake.scene.show).toHaveBeenLastCalledWith("after", 0);
});

it("keeps the flat street where 3D is not available, with a line only for a route", async () => {
  vi.stubGlobal("IntersectionObserver", SeenObserver);
  allowWebGl(false);
  fake.create.mockClear();
  const user = userEvent.setup();

  const { container } = render(<RouteScene analysis={analysis} network={network} />);
  expect(container.querySelector(".af-route-line")).toBeInTheDocument();

  await user.click(screen.getByRole("radio", { name: "Before repairs" }));
  expect(container.querySelector(".af-route-line")).not.toBeInTheDocument();
  expect(screen.getByRole("status")).toHaveTextContent("No modeled route for this selection.");
  expect(fake.create).not.toHaveBeenCalled();
});

it("shows the barrier whose marker is chosen, by keyboard too", async () => {
  const user = userEvent.setup();
  const { container } = render(<RouteScene analysis={analysis} network={network} />);
  const scene = within(screen.getByRole("region", { name: "Route visualization" }));
  const markers = scene.getAllByRole("button", { name: /^Barrier \d/ });
  expect(markers[0]).toHaveAttribute("aria-pressed", "true");

  markers[1]!.focus();
  await user.keyboard("{Enter}");

  expect(markers[1]).toHaveAttribute("aria-pressed", "true");
  expect(markers[0]).toHaveAttribute("aria-pressed", "false");
  expect(scene.getByText(/^Modeled repair: Repair/)).toBeVisible();
  expect(await axeViolations(container)).toEqual([]);
});

it.each([
  [true, true, "Blocking barrier and proposed repair"],
  [true, false, "Blocking barrier"],
  [false, true, "Barrier on this trip and proposed repair"],
  [false, false, "Barrier on this trip"],
])("calls a barrier blocking only if it is: %s, repair: %s", (blocks, hasRepair, heading) => {
  const barrier = { ...analysis.affecting_barriers[0]!, blocks_profile: blocks };
  const repair = hasRepair ? network.repairs[0] : undefined;
  render(<RouteCutaway barrier={barrier} repair={repair} network={network} />);

  expect(screen.getByRole("heading", { name: heading })).toBeVisible();
});

it("says when a route depends on unverified barriers", () => {
  const uncertain = { ...analysis.after_repairs, status: "uncertain" as const };
  render(<RouteScene analysis={{ ...analysis, after_repairs: uncertain }} network={network} />);

  expect(screen.getByRole("status")).toHaveTextContent(/only if the unverified barriers/);
});
