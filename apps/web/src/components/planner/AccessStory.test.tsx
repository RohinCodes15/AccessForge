import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { axeViolations } from "@/test/axe";

// vi.mock factories are hoisted above the imports, so their shared pieces are hoisted too.
const { goTo, dispose, startParticleScene, picture, blank } = vi.hoisted(() => {
  const goTo = vi.fn<(index: number) => Promise<void>>(() => Promise.resolve());
  const dispose = vi.fn();
  // A plain flag, not a vi.fn: vitest reports errors thrown by mocks even when code catches them.
  const picture = { shouldFail: false };
  const blank = () => {
    if (picture.shouldFail) throw new Error("No canvas");
    return document.createElement("canvas");
  };
  return {
    goTo,
    dispose,
    startParticleScene: vi.fn(() => Promise.resolve({ goTo, dispose })),
    picture,
    blank,
  };
});
vi.mock("./particle-scene", () => ({ startParticleScene }));
vi.mock("./story-pictures", () => ({
  drawTripScene: blank,
  drawBlockedScene: blank,
  drawRepairScene: blank,
  drawOpenScene: blank,
}));

import { AccessStory } from "./AccessStory";

const currentPart = () =>
  screen.getAllByRole("listitem").find((item) => item.getAttribute("aria-current") === "step");

/** Reports every observed element as in view at once. */
class InView implements Partial<IntersectionObserver> {
  constructor(private readonly callback: IntersectionObserverCallback) {}
  observe = (target: Element) =>
    this.callback(
      [{ isIntersecting: true, target } as IntersectionObserverEntry],
      this as unknown as IntersectionObserver,
    );
  unobserve = () => {};
  disconnect = () => {};
}

async function renderReadyStory() {
  const view = render(<AccessStory />);
  await waitFor(() => expect(startParticleScene).toHaveBeenCalled());
  await waitFor(() => expect(screen.queryByRole("status")).not.toBeInTheDocument());
  return view;
}

describe("AccessStory", () => {
  beforeEach(() => {
    vi.stubGlobal("IntersectionObserver", InView);
    goTo.mockReset();
    goTo.mockImplementation(() => Promise.resolve());
    dispose.mockClear();
    startParticleScene.mockClear();
    picture.shouldFail = false;
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("plays the next part each time its button is pressed, then starts over", async () => {
    // Arrange
    const user = userEvent.setup();
    const { container, unmount } = await renderReadyStory();
    expect(await axeViolations(container)).toEqual([]);

    // Act and assert, part by part
    await user.click(screen.getByRole("button", { name: "Start the trip" }));
    expect(goTo).toHaveBeenLastCalledWith(1);
    expect(currentPart()).toHaveTextContent(/curb stops it/i);
    await user.click(screen.getByRole("button", { name: "Find the best repair" }));
    expect(goTo).toHaveBeenLastCalledWith(2);
    await user.click(screen.getByRole("button", { name: "Build the ramp" }));
    expect(goTo).toHaveBeenLastCalledWith(3);
    await user.click(screen.getByRole("button", { name: "Play it again" }));
    expect(goTo).toHaveBeenLastCalledWith(0);
    expect(currentPart()).toHaveTextContent(/a short trip/i);

    unmount();
    expect(dispose).toHaveBeenCalled();
  });

  it("finishes the part that is playing, then jumps to the last one asked for", async () => {
    // Arrange: the first morph stays in progress until the test finishes it.
    let finishMorph: () => void = () => {};
    goTo.mockImplementationOnce(() => new Promise<void>((resolve) => (finishMorph = resolve)));
    const user = userEvent.setup();
    await renderReadyStory();

    // Act: two more choices arrive while the first part is still playing.
    await user.click(screen.getByRole("button", { name: "The curb stops it" }));
    await user.click(screen.getByRole("button", { name: "One repair, ranked first" }));
    await user.click(screen.getByRole("button", { name: "The way is open" }));

    // Assert: the text follows at once, the picture waits its turn and skips the middle.
    expect(currentPart()).toHaveTextContent(/way is open/i);
    expect(goTo.mock.calls).toEqual([[1]]);
    await act(async () => finishMorph());
    expect(goTo.mock.calls).toEqual([[1], [3]]);
  });

  it("tells the story in text, rather than breaking, when the 3D scene cannot start", async () => {
    // Arrange
    vi.spyOn(console, "error").mockImplementation(() => {});
    picture.shouldFail = true;

    // Act
    render(<AccessStory />);

    // Assert
    await waitFor(() =>
      expect(screen.getByRole("status")).toHaveTextContent(/cannot show the animated story/i),
    );
    expect(screen.getByText(/appointment at Washington Hospital/i)).toBeInTheDocument();
    expect(screen.getByText(/ranks this ramp first/i)).toBeInTheDocument();
  });
});
