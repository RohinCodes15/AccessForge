import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CityBackdrop } from "./CityBackdrop";

const fake = vi.hoisted(() => ({
  isReduced: false,
  settle: () => {},
  scene: {
    resize: vi.fn(),
    setPlaying: vi.fn(),
    lean: vi.fn(),
    approach: vi.fn(),
    show: vi.fn(),
    dispose: vi.fn(),
  },
  create: vi.fn(),
}));
vi.mock("@/components/motion/use-prefers-reduced-motion", () => ({
  usePrefersReducedMotion: () => fake.isReduced,
}));
vi.mock("@/components/scene/city-scene", () => ({ createCityScene: fake.create }));

const SEATTLE = { slug: "seattle", points: [[-122.33, 47.6]] } as const;
const DC = { slug: "dc", points: [[-77.03, 38.9]] } as const;
/** Each city's model is only its name here; the scene that reads it is a fake. */
const modelOf = (url: string) => ({ slug: url.replace(/^.*\/(\w+)\.json$/, "$1") });

const state = (container: HTMLElement) =>
  container.querySelector("canvas")!.getAttribute("data-scene");
const allowWebGl = (isAllowed: boolean) =>
  vi
    .spyOn(HTMLCanvasElement.prototype, "getContext")
    .mockReturnValue((isAllowed ? {} : null) as never);

beforeEach(() => {
  fake.isReduced = false;
  vi.clearAllMocks();
  fake.create.mockImplementation(
    (_canvas: unknown, _first: unknown, options: { onSettled: () => void }) => {
      fake.settle = options.onSettled;
      return fake.scene;
    },
  );
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => Response.json(modelOf(url))),
  );
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("CityBackdrop", () => {
  it("plays the city, and lets people pause and resume it", async () => {
    allowWebGl(true);
    render(<CityBackdrop city={SEATTLE} />);

    await userEvent.click(await screen.findByRole("button", { name: "Pause city animation" }));
    expect(fake.scene.setPlaying).toHaveBeenLastCalledWith(false);

    await userEvent.click(screen.getByRole("button", { name: "Play city animation" }));
    expect(fake.scene.setPlaying).toHaveBeenLastCalledWith(true);
  });

  it("shows one still picture when motion is reduced", async () => {
    allowWebGl(true);
    fake.isReduced = true;

    const { container } = render(<CityBackdrop city={SEATTLE} />);

    await waitFor(() => expect(state(container)).toBe("still"));
    expect(fake.create.mock.calls[0]![2]).toMatchObject({ isStill: true });
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("drops the pause button once a slow device settles on a still picture", async () => {
    allowWebGl(true);
    render(<CityBackdrop city={SEATTLE} />);
    await screen.findByRole("button", { name: "Pause city animation" });

    act(() => fake.settle());

    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("leaves the plain background when the browser cannot draw 3D", async () => {
    allowWebGl(false);

    const { container } = render(<CityBackdrop city={SEATTLE} />);
    await new Promise((resolve) => setTimeout(resolve, 250));

    expect(state(container)).toBe("loading");
    expect(fake.create).not.toHaveBeenCalled();
  });

  it("frees the scene when the page is left", async () => {
    allowWebGl(true);
    const { unmount } = render(<CityBackdrop city={SEATTLE} />);
    await screen.findByRole("button", { name: "Pause city animation" });

    unmount();

    expect(fake.scene.dispose).toHaveBeenCalledOnce();
  });

  it("raises the city someone points at, with that city's barriers", async () => {
    allowWebGl(true);
    const { rerender } = render(<CityBackdrop city={SEATTLE} />);
    await screen.findByRole("button", { name: "Pause city animation" });

    rerender(<CityBackdrop city={DC} />);

    await waitFor(() =>
      expect(fake.scene.show).toHaveBeenCalledExactlyOnceWith({
        model: { slug: "dc" },
        barriers: DC.points,
      }),
    );
  });

  it("does not lose a city chosen while the first one is still loading", async () => {
    allowWebGl(true);
    const { rerender } = render(<CityBackdrop city={SEATTLE} />);

    rerender(<CityBackdrop city={DC} />);

    await waitFor(() =>
      expect(fake.scene.show).toHaveBeenLastCalledWith({
        model: { slug: "dc" },
        barriers: DC.points,
      }),
    );
  });
});
