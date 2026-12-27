import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Activity, StrictMode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PageStreet } from "@/components/ui/PageStreet";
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
// The page asks the browser once and keeps the answer, so each test gives its own.
const canDrawWebGl = vi.hoisted(() => vi.fn(() => true));
vi.mock("@/components/scene/city-scene", () => ({ createCityScene: fake.create }));
vi.mock("@/lib/webgl", async (original) => ({
  ...(await original<typeof import("@/lib/webgl")>()),
  canDrawWebGl,
  hasGraphicsChip: () => true,
}));
const createStreet = vi.hoisted(() => vi.fn());
vi.mock("@/components/scene/street-scene", () => ({ createStreetScene: createStreet }));

const SEATTLE = { slug: "seattle", points: [[-122.33, 47.6]] } as const;
const DC = { slug: "dc", points: [[-77.03, 38.9]] } as const;
/** Each city's model is only its name here; the scene that reads it is a fake. */
const modelOf = (url: string) => ({ slug: url.replace(/^.*\/(\w+)\.json$/, "$1") });

const state = (container: HTMLElement) =>
  container.querySelector("canvas")!.getAttribute("data-scene");
const allowWebGl = (isAllowed: boolean) => canDrawWebGl.mockReturnValue(isAllowed);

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

  it("draws on a new canvas when a page that was put aside is shown again", async () => {
    allowWebGl(true);
    const aside = (mode: "visible" | "hidden") => (
      <Activity mode={mode}>
        <CityBackdrop city={SEATTLE} />
      </Activity>
    );
    const { container, rerender } = render(aside("visible"));
    await waitFor(() => expect(state(container)).toBe("moving"));
    const first = container.querySelector("canvas");

    rerender(aside("hidden"));
    expect(fake.scene.dispose).toHaveBeenCalledTimes(1);
    rerender(aside("visible"));
    expect(state(container)).toBe("loading");
    await waitFor(() => expect(state(container)).toBe("moving"));

    // The first canvas lost its context for good when its scene was put away.
    expect(container.querySelector("canvas")).not.toBe(first);
    expect(fake.create.mock.lastCall![0]).toBe(container.querySelector("canvas"));
  });

  it("draws on the canvas in the page when React mounts everything twice", async () => {
    allowWebGl(true);

    // The development server does this. A scene on the thrown-away canvas is never seen.
    const { container } = render(<CityBackdrop city={SEATTLE} />, { wrapper: StrictMode });
    await waitFor(() => expect(state(container)).toBe("moving"));

    expect(fake.create.mock.lastCall![0]).toBe(container.querySelector("canvas"));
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

  describe("with a street further down the page", () => {
    const page = (
      <>
        <PageStreet view="closing">Skyline</PageStreet>
        <CityBackdrop city={SEATTLE} />
      </>
    );
    beforeEach(() => {
      createStreet.mockResolvedValue({ ...fake.scene, setSeen: vi.fn() });
      vi.stubGlobal(
        "IntersectionObserver",
        class {
          constructor(private readonly report: IntersectionObserverCallback) {}
          observe() {
            this.report([{ isIntersecting: true } as IntersectionObserverEntry], this as never);
          }
          disconnect() {}
        },
      );
    });

    it("is drawn before any work on the street starts", async () => {
      allowWebGl(true);
      let finish: (scene: typeof fake.scene) => void = () => {};
      fake.create.mockReturnValue(new Promise((resolve) => (finish = resolve)));
      render(page);
      await waitFor(() => expect(fake.create).toHaveBeenCalled());
      await new Promise((resolve) => setTimeout(resolve, 300));
      expect(createStreet).not.toHaveBeenCalled();

      finish(fake.scene);

      await waitFor(() => expect(createStreet).toHaveBeenCalled());
    });

    it.each([
      ["cannot be drawn", () => fake.create.mockRejectedValue(new Error("no context"))],
      ["is not wanted", () => allowWebGl(false)],
    ])("does not hold up the street when it %s", async (_, given) => {
      allowWebGl(true);
      vi.spyOn(console, "error").mockImplementation(() => {});
      given();
      render(page);

      await waitFor(() => expect(createStreet).toHaveBeenCalled());
    });

    it("is put away when the page is left while it is being built", async () => {
      allowWebGl(true);
      let finish: (scene: typeof fake.scene) => void = () => {};
      fake.create.mockReturnValue(new Promise((resolve) => (finish = resolve)));
      const { unmount } = render(page);
      await waitFor(() => expect(fake.create).toHaveBeenCalled());

      unmount();
      finish(fake.scene);

      await waitFor(() => expect(fake.scene.dispose).toHaveBeenCalledOnce());
    });
  });
});
