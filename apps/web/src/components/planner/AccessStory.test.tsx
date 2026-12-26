import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { axeViolations } from "@/test/axe";
import { AccessStory } from "./AccessStory";

// What the story tells its 3D scene, and what stands in for it. The scene itself needs a graphics
// chip: e2e/street-stage.spec.ts draws it.

const fake = vi.hoisted(() => ({
  scene: {
    resize: vi.fn(),
    setSeen: vi.fn(),
    setStory: vi.fn(),
    lean: vi.fn(),
    point: vi.fn(() => false),
    leave: vi.fn(),
    poke: vi.fn(),
    dispose: vi.fn(),
  },
  create: vi.fn(),
}));
vi.mock("@/components/scene/side-scene", () => ({ createSideScene: fake.create }));

/** Says at once that everything it watches is in view. */
class InView {
  constructor(private readonly report: IntersectionObserverCallback) {}
  observe(target: Element) {
    this.report([{ isIntersecting: true, target } as IntersectionObserverEntry], this as never);
  }
  unobserve() {}
  disconnect() {}
}
const allowWebGl = (isAllowed: boolean) =>
  vi
    .spyOn(HTMLCanvasElement.prototype, "getContext")
    .mockReturnValue((isAllowed ? {} : null) as never);
const stateOf = (container: HTMLElement) => container.querySelector("canvas")!.dataset.street;
const pictureOf = (container: HTMLElement) =>
  container.querySelector("figure image")!.getAttribute("href");
const currentPart = () =>
  screen.getAllByRole("listitem").find((item) => item.getAttribute("aria-current") === "step");

describe("AccessStory", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal("IntersectionObserver", InView);
    fake.create.mockResolvedValue(fake.scene);
    allowWebGl(true);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("plays the next part each time its button is pressed, then starts over", async () => {
    const user = userEvent.setup();
    const { container } = render(<AccessStory />);
    await waitFor(() => expect(stateOf(container)).toBe("moving"));
    expect(fake.create.mock.calls[0]![1]).toMatchObject({ kind: "story" });
    expect(fake.scene.setStory).toHaveBeenLastCalledWith(0);
    expect(await axeViolations(container)).toEqual([]);

    const presses = ["Start the trip", "Find the best repair", "Build the ramp", "Play it again"];
    const titles = [/curb stops it/i, /ranked first/i, /way is open/i, /a short trip/i];
    for (const [index, name] of presses.entries()) {
      await user.click(screen.getByRole("button", { name }));
      expect(fake.scene.setStory).toHaveBeenLastCalledWith((index + 1) % presses.length);
      expect(currentPart()).toHaveTextContent(titles[index]!);
    }
  });

  it("jumps straight to any part, without playing those between", async () => {
    const user = userEvent.setup();
    const { container } = render(<AccessStory />);
    await waitFor(() => expect(stateOf(container)).toBe("moving"));
    fake.scene.setStory.mockClear();

    await user.click(screen.getByRole("button", { name: "The way is open" }));
    await user.click(screen.getByRole("button", { name: "The curb stops it" }));

    expect(fake.scene.setStory.mock.calls).toEqual([[3], [1]]);
  });

  it("starts the scene at the part chosen while it was loading", async () => {
    let finish: (scene: unknown) => void = () => {};
    fake.create.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    const user = userEvent.setup();
    render(<AccessStory />);
    await waitFor(() => expect(fake.create).toHaveBeenCalled());

    await user.click(screen.getByRole("button", { name: "One repair, ranked first" }));
    finish(fake.scene);

    await waitFor(() => expect(fake.scene.setStory.mock.calls).toEqual([[2]]));
  });

  it("tells the story in pictures and text where 3D is not available", async () => {
    allowWebGl(false);
    const user = userEvent.setup();
    const { container } = render(<AccessStory />);
    expect(pictureOf(container)).toBe("/pictures/story-1.webp");

    await user.click(screen.getByRole("button", { name: "Start the trip" }));

    expect(pictureOf(container)).toBe("/pictures/story-2.webp");
    expect(stateOf(container)).toBe("drawing");
    expect(currentPart()).toHaveTextContent(/the curb has no ramp/i);
    expect(fake.create).not.toHaveBeenCalled();
  });
});
