import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { motionValue } from "motion/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { StreetStage } from "./StreetStage";

const fake = vi.hoisted(() => ({
  isReduced: false,
  settle: () => {},
  scene: {
    resize: vi.fn(),
    setProgress: vi.fn(),
    setAlive: vi.fn(),
    setSeen: vi.fn(),
    swing: vi.fn(),
    point: vi.fn(() => true),
    leave: vi.fn(),
    poke: vi.fn(),
    pokeNext: vi.fn(),
    dispose: vi.fn(),
  },
  create: vi.fn(),
}));
vi.mock("@/components/motion/use-prefers-reduced-motion", () => ({
  usePrefersReducedMotion: () => fake.isReduced,
}));
vi.mock("@/components/scene/street-scene", () => ({ createStreetScene: fake.create }));

const canvasOf = (container: HTMLElement) => container.querySelector("canvas")!;
const stateOf = (container: HTMLElement) => canvasOf(container).getAttribute("data-street");
const allowWebGl = (isAllowed: boolean) =>
  vi
    .spyOn(HTMLCanvasElement.prototype, "getContext")
    .mockReturnValue((isAllowed ? {} : null) as never);

/** Says at once that everything it watches is in view. */
class SeenObserver {
  constructor(private readonly report: IntersectionObserverCallback) {}
  observe() {
    this.report([{ isIntersecting: true } as IntersectionObserverEntry], this as never);
  }
  disconnect() {}
}

async function renderReady(progress = motionValue(0)) {
  const view = render(<StreetStage progress={progress} />);
  await waitFor(() => expect(stateOf(view.container)).not.toBe("drawing"));
  const canvas = canvasOf(view.container);
  canvas.setPointerCapture = vi.fn();
  canvas.getBoundingClientRect = () => ({ left: 0, top: 0, width: 200, height: 100 }) as DOMRect;
  return { ...view, canvas };
}

beforeEach(() => {
  fake.isReduced = false;
  vi.clearAllMocks();
  fake.create.mockImplementation((_canvas: unknown, options: { onSettled: () => void }) => {
    fake.settle = options.onSettled;
    return fake.scene;
  });
  vi.stubGlobal("IntersectionObserver", SeenObserver);
  allowWebGl(true);
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("StreetStage", () => {
  it("keeps the drawing, without controls, where 3D is not available", () => {
    allowWebGl(false);

    const { container } = render(<StreetStage progress={motionValue(0)} />);

    expect(container.querySelector("svg")).toBeInTheDocument();
    expect(stateOf(container)).toBe("drawing");
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("keeps the drawing when the model fails to build", async () => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    fake.create.mockImplementation(() => {
      throw new Error("no memory");
    });

    const { container } = render(<StreetStage progress={motionValue(0)} />);

    await waitFor(() => expect(logged).toHaveBeenCalled());
    expect(stateOf(container)).toBe("drawing");
    expect(container.querySelector("svg")).toBeInTheDocument();
  });

  it("hands the scene its labels and follows the story's progress", async () => {
    const progress = motionValue(0.25);
    await renderReady(progress);

    act(() => progress.set(0.5));

    const { labels } = fake.create.mock.calls[0]![1];
    expect(Object.keys(labels)).toEqual(["home", "library", "ramp-near", "ramp-far", "slab"]);
    expect(fake.scene.setProgress).toHaveBeenCalledWith(0.25);
    await waitFor(() => expect(fake.scene.setProgress).toHaveBeenLastCalledWith(0.5));
  });

  it("pokes on a click and swings on a drag, never both", async () => {
    const { canvas } = await renderReady();

    fireEvent.pointerDown(canvas, { clientX: 100, clientY: 50, pointerId: 1 });
    fireEvent.pointerUp(canvas, { clientX: 100, clientY: 50, pointerId: 1 });
    expect(fake.scene.poke).toHaveBeenCalledTimes(1);
    expect(fake.scene.swing).not.toHaveBeenCalled();

    fireEvent.pointerDown(canvas, { clientX: 100, clientY: 50, pointerId: 1 });
    fireEvent.pointerMove(canvas, { clientX: 150, clientY: 50, pointerId: 1 });
    fireEvent.pointerUp(canvas, { clientX: 150, clientY: 50, pointerId: 1 });
    expect(fake.scene.swing).toHaveBeenCalledTimes(1);
    expect(fake.scene.poke).toHaveBeenCalledTimes(1);
  });

  it("shows a pointing hand over things that answer", async () => {
    const { canvas } = await renderReady();

    fireEvent.pointerMove(canvas, { clientX: 100, clientY: 50 });
    expect(canvas.style.cursor).toBe("pointer");

    fireEvent.pointerLeave(canvas);
    expect(fake.scene.leave).toHaveBeenCalled();
  });

  it("does with buttons everything the pointer can do, and pauses", async () => {
    const user = userEvent.setup();
    await renderReady();

    await user.click(screen.getByRole("button", { name: "Turn the street left" }));
    await user.click(screen.getByRole("button", { name: "Turn the street right" }));
    await user.click(screen.getByRole("button", { name: "Surprise me" }));
    await user.click(screen.getByRole("button", { name: "Pause the street" }));

    const [[left], [right]] = fake.scene.swing.mock.calls as unknown as [[number], [number]];
    expect(left).toBe(-right);
    expect(fake.scene.pokeNext).toHaveBeenCalledTimes(1);
    expect(fake.scene.setAlive).toHaveBeenLastCalledWith(false);

    await user.click(screen.getByRole("button", { name: "Play the street" }));
    expect(fake.scene.setAlive).toHaveBeenLastCalledWith(true);
  });

  it("offers no pause once the scene has settled by itself", async () => {
    await renderReady();

    act(() => fake.settle());

    expect(screen.queryByRole("button", { name: "Pause the street" })).not.toBeInTheDocument();
  });

  it("stays still for people who ask for less motion, but can still be turned", async () => {
    fake.isReduced = true;

    await renderReady();

    expect(fake.create.mock.calls[0]![1]).toMatchObject({ isStill: true });
    expect(screen.getAllByRole("button").map(({ textContent }) => textContent)).toEqual([
      "Turn the street left",
      "Turn the street right",
    ]);
  });

  it("throws away a scene that is finished after the reader has left", async () => {
    let finish: (scene: unknown) => void = () => {};
    fake.create.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    const { unmount } = render(<StreetStage progress={motionValue(0)} />);
    await waitFor(() => expect(fake.create).toHaveBeenCalled());

    unmount();
    finish(fake.scene);

    await waitFor(() => expect(fake.scene.dispose).toHaveBeenCalledTimes(1));
  });

  it("lets go of the scene when it leaves the page", async () => {
    const { unmount } = await renderReady();

    unmount();

    expect(fake.scene.dispose).toHaveBeenCalled();
  });
});
