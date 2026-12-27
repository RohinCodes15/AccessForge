import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { axeViolations } from "@/test/axe";
import { PilotSummary } from "./PilotSummary";
import { ReportHouse } from "./ReportHouse";

const fake = vi.hoisted(() => ({
  hasChip: true,
  scene: {
    show: vi.fn(),
    replay: vi.fn(),
    swing: vi.fn(),
    point: vi.fn(() => false),
    leave: vi.fn(),
    poke: vi.fn(),
    resize: vi.fn(),
    setSeen: vi.fn(),
    dispose: vi.fn(),
  },
}));
vi.mock("@/lib/webgl", async (original) => ({
  ...(await original<typeof import("@/lib/webgl")>()),
  hasGraphicsChip: () => fake.hasChip,
}));
vi.mock("@/components/scene/house-scene", () => ({
  createHouseScene: vi.fn(async () => fake.scene),
}));
class SeenObserver {
  constructor(private readonly report: IntersectionObserverCallback) {}
  observe(target: Element) {
    this.report([{ isIntersecting: true, target } as IntersectionObserverEntry], this as never);
  }
  unobserve() {}
  disconnect() {}
}
const answer = (by_state: Record<string, number>, total: number) =>
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => {
      const data = { total, by_state, by_type: {}, first_report_at: null, last_report_at: null };
      return new Response(JSON.stringify({ data, error: null, meta: {} }));
    }),
  );
const renderHouse = () =>
  render(
    <PilotSummary>
      <ReportHouse />
    </PilotSummary>,
  );

beforeEach(() => {
  vi.clearAllMocks();
  fake.hasChip = true;
  vi.stubGlobal("IntersectionObserver", SeenObserver);
});
afterEach(() => vi.unstubAllGlobals());

it("lights one window for each report, and plays the evening again when asked", async () => {
  answer({ confirmed: 2, unverified: 1 }, 3);
  const { container } = renderHouse();

  await waitFor(() => expect(fake.scene.show).toHaveBeenCalled());
  const [occupants] = fake.scene.show.mock.lastCall as [readonly { group: string }[]];
  expect(occupants.map(({ group }) => group)).toEqual(["verified", "verified", "pending"]);
  await userEvent.click(await screen.findByRole("button", { name: "Play the evening again" }));

  expect(fake.scene.replay).toHaveBeenCalledOnce();
  expect(await axeViolations(container)).toEqual([]);
});

it("leaves every window dark, and says so, while nobody has reported", async () => {
  answer({}, 0);
  renderHouse();

  expect((await screen.findAllByText("Every window is waiting for a report.")).length).toBe(2);
  expect(fake.scene.show).not.toHaveBeenCalled();
});

it("shows the flat house with the same windows where 3D is not available", async () => {
  fake.hasChip = false;
  answer({ confirmed: 2, resolved: 2 }, 4);
  const { container } = renderHouse();

  await waitFor(() => expect(container.querySelectorAll("[data-stand-in] rect")).toHaveLength(4));
  expect(screen.queryByRole("button")).not.toBeInTheDocument();
});
