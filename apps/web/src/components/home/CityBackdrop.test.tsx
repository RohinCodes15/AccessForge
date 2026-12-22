import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CityBackdrop } from "./CityBackdrop";

const fake = vi.hoisted(() => ({
  isReduced: false,
  settle: () => {},
  scene: { resize: vi.fn(), setPlaying: vi.fn(), lean: vi.fn(), dispose: vi.fn() },
  create: vi.fn(),
}));
vi.mock("@/components/motion/use-prefers-reduced-motion", () => ({
  usePrefersReducedMotion: () => fake.isReduced,
}));
vi.mock("./city-scene", () => ({ createCityScene: fake.create }));

const state = (container: HTMLElement) =>
  container.querySelector("canvas")!.getAttribute("data-scene");
const allowWebGl = (isAllowed: boolean) =>
  vi
    .spyOn(HTMLCanvasElement.prototype, "getContext")
    .mockReturnValue((isAllowed ? {} : null) as never);

beforeEach(() => {
  fake.isReduced = false;
  vi.clearAllMocks();
  fake.create.mockImplementation((_canvas: unknown, options: { onSettled: () => void }) => {
    fake.settle = options.onSettled;
    return fake.scene;
  });
});
afterEach(() => vi.restoreAllMocks());

describe("CityBackdrop", () => {
  it("plays the city, and lets people pause and resume it", async () => {
    allowWebGl(true);
    render(<CityBackdrop />);

    await userEvent.click(await screen.findByRole("button", { name: "Pause city animation" }));
    expect(fake.scene.setPlaying).toHaveBeenLastCalledWith(false);

    await userEvent.click(screen.getByRole("button", { name: "Play city animation" }));
    expect(fake.scene.setPlaying).toHaveBeenLastCalledWith(true);
  });

  it("shows one still picture when motion is reduced", async () => {
    allowWebGl(true);
    fake.isReduced = true;

    const { container } = render(<CityBackdrop />);

    await waitFor(() => expect(state(container)).toBe("still"));
    expect(fake.create.mock.calls[0]![1]).toMatchObject({ isStill: true });
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("drops the pause button once a slow device settles on a still picture", async () => {
    allowWebGl(true);
    render(<CityBackdrop />);
    await screen.findByRole("button", { name: "Pause city animation" });

    act(() => fake.settle());

    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("leaves the plain background when the browser cannot draw 3D", async () => {
    allowWebGl(false);

    const { container } = render(<CityBackdrop />);
    await new Promise((resolve) => setTimeout(resolve, 250));

    expect(state(container)).toBe("loading");
    expect(fake.create).not.toHaveBeenCalled();
  });

  it("frees the scene when the page is left", async () => {
    allowWebGl(true);
    const { unmount } = render(<CityBackdrop />);
    await screen.findByRole("button", { name: "Pause city animation" });

    unmount();

    expect(fake.scene.dispose).toHaveBeenCalledOnce();
  });
});
