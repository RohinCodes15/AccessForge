import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { motionValue } from "motion/react";
import { Activity } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AccessPromises } from "@/components/about/AccessPromises";
import { HowItWorks } from "@/components/home/HowItWorks";
import { StreetStage } from "@/components/home/StreetStage";
import { HOME_X } from "@/components/home/street-ride";
import { StreetRide } from "@/components/home/StreetRide";
import { AccessStory } from "@/components/planner/AccessStory";
import { RidePicture } from "@/components/routing/RidePicture";
import { TripStreet } from "@/components/trips/TripStreet";
import { PageStreet } from "@/components/ui/PageStreet";

// What the pages tell their 3D scenes, and what stands in for them. The scenes themselves need a
// graphics chip: e2e/street-stage.spec.ts draws them.

const fake = vi.hoisted(() => {
  const shared = () => ({ resize: vi.fn(), setSeen: vi.fn(), dispose: vi.fn() });
  return {
    isReduced: false,
    hasChip: true,
    street: {
      ...shared(),
      swing: vi.fn(),
      setAlive: vi.fn(),
      point: vi.fn(() => true),
      leave: vi.fn(),
      poke: vi.fn(),
      pokeNext: vi.fn(),
    },
    side: {
      ...shared(),
      setRide: vi.fn(),
      setFixed: vi.fn(),
      setTrip: vi.fn(),
      lean: vi.fn(),
      point: vi.fn(() => false),
      leave: vi.fn(),
      poke: vi.fn(),
    },
    steps: {
      ...shared(),
      goTo: vi.fn(),
      show: vi.fn(),
      point: vi.fn(() => "grab"),
      press: vi.fn(),
      release: vi.fn(),
      cancel: vi.fn(),
      leave: vi.fn(),
    },
    promises: {
      ...shared(),
      goTo: vi.fn(),
      show: vi.fn(),
      point: vi.fn(() => "pointer"),
      press: vi.fn(),
      release: vi.fn(),
      cancel: vi.fn(),
      leave: vi.fn(),
    },
    ride: { ...shared(), ride: vi.fn(), setPlaying: vi.fn() },
    createPromises: vi.fn(),
    createStreet: vi.fn(),
    createSide: vi.fn(),
    createSteps: vi.fn(),
    createRide: vi.fn(),
  };
});
vi.mock("@/components/motion/use-prefers-reduced-motion", () => ({
  usePrefersReducedMotion: () => fake.isReduced,
}));
vi.mock("@/lib/webgl", async (original) => ({
  ...(await original<typeof import("@/lib/webgl")>()),
  hasGraphicsChip: () => fake.hasChip,
}));
vi.mock("@/components/scene/street-scene", () => ({ createStreetScene: fake.createStreet }));
vi.mock("@/components/scene/side-scene", () => ({ createSideScene: fake.createSide }));
vi.mock("@/components/scene/step-scene", () => ({ createStepScene: fake.createSteps }));
vi.mock("@/components/scene/promise-scene", () => ({ createPromiseScene: fake.createPromises }));
vi.mock("@/components/scene/street-ride-scene", () => ({ createRideScene: fake.createRide }));

/** Says at once that everything it watches is in view. */
class SeenObserver {
  constructor(private readonly report: IntersectionObserverCallback) {}
  observe(target: Element) {
    this.report([{ isIntersecting: true, target } as IntersectionObserverEntry], this as never);
  }
  unobserve() {}
  disconnect() {}
}
const canvasOf = (container: HTMLElement) => container.querySelector("canvas")!;
const whenReady = (container: HTMLElement, state = "moving") =>
  waitFor(() => expect(canvasOf(container).dataset.street).toBe(state));

beforeEach(() => {
  vi.clearAllMocks();
  fake.isReduced = false;
  fake.createStreet.mockResolvedValue(fake.street);
  fake.createSide.mockResolvedValue(fake.side);
  fake.createSteps.mockResolvedValue(fake.steps);
  fake.createPromises.mockResolvedValue(fake.promises);
  fake.createRide.mockResolvedValue(fake.ride);
  vi.stubGlobal("IntersectionObserver", SeenObserver);
  fake.hasChip = true;
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("the flat drawing under a 3D scene", () => {
  const scenes = {
    PageStreet: <PageStreet view="planner">Skyline</PageStreet>,
    StreetStage: <StreetStage progress={motionValue(0)} />,
    StreetRide: <StreetRide fixed={0} summary="The trip" skyline="Skyline" />,
    TripStreet: <TripStreet hasStart hasEnd={false} purpose="" />,
    AccessStory: <AccessStory />,
    RidePicture: (
      <RidePicture lanes={[]} profileId="wheelchair">
        Street
      </RidePicture>
    ),
  };
  const drawingsOf = (container: HTMLElement) => [
    ...container.querySelectorAll<HTMLElement>("[data-stand-in]"),
  ];
  const HIDDEN = /(^| )(opacity-0|hidden)( |$)/;

  describe.each(Object.entries(scenes))("%s", (_, scene) => {
    it("stays hidden while the scene is on its way, so nothing is swapped for it", () => {
      const never = new Promise(() => {});
      for (const create of [fake.createStreet, fake.createSide, fake.createRide])
        create.mockReturnValue(never);

      const { container } = render(scene);

      expect(canvasOf(container).dataset.street).toBe("drawing");
      expect(drawingsOf(container).length).toBeGreaterThan(0);
      drawingsOf(container).forEach((drawing) =>
        expect(drawing.getAttribute("class")).toMatch(HIDDEN),
      );
    });

    it("shows where 3D is not available", async () => {
      fake.hasChip = false;

      const { container } = render(scene);

      expect(drawingsOf(container).length).toBeGreaterThan(0);
      await waitFor(() =>
        drawingsOf(container).forEach((drawing) =>
          expect(drawing.getAttribute("class") ?? "").not.toMatch(HIDDEN),
        ),
      );
    });

    it("shows when the scene cannot be drawn", async () => {
      vi.spyOn(console, "error").mockImplementation(() => {});
      for (const create of [fake.createStreet, fake.createSide, fake.createRide])
        create.mockRejectedValue(new Error("no memory left"));

      const { container } = render(scene);

      await waitFor(() =>
        drawingsOf(container).forEach((drawing) =>
          expect(drawing.getAttribute("class") ?? "").not.toMatch(HIDDEN),
        ),
      );
    });
  });

  it("is marked in the steps of the home page only where 3D is not available", async () => {
    const { container, unmount } = render(<HowItWorks />);
    expect(canvasOf(container)).not.toHaveAttribute("data-flat");
    unmount();
    fake.hasChip = false;

    const flat = render(<HowItWorks />);

    await waitFor(() => expect(canvasOf(flat.container)).toHaveAttribute("data-flat"));
  });
});

describe("PageStreet", () => {
  const page = (
    <PageStreet view="planner">
      <p>Skyline</p>
    </PageStreet>
  );

  it("leaves the skyline, without controls, where 3D is not available", () => {
    fake.hasChip = false;

    const { container } = render(page);

    expect(screen.getByText("Skyline")).toBeInTheDocument();
    expect(canvasOf(container).dataset.street).toBe("drawing");
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("goes by the newest report when a jump down the page sends two at once", async () => {
    vi.stubGlobal(
      "IntersectionObserver",
      class extends SeenObserver {
        constructor(report: IntersectionObserverCallback) {
          super(([seen], observer) =>
            report([{ ...seen!, isIntersecting: false }, seen!], observer),
          );
        }
      },
    );

    const { container } = render(page);

    await whenReady(container);
    expect(fake.street.setSeen).toHaveBeenLastCalledWith(true);
  });

  it("builds one scene at a time, the first one on the page first", async () => {
    let finish = () => {};
    fake.createStreet.mockReturnValueOnce(
      new Promise((resolve) => {
        finish = () => resolve(fake.street);
      }),
    );
    render(
      <>
        {page}
        <HowItWorks />
      </>,
    );
    await waitFor(() => expect(fake.createStreet).toHaveBeenCalled());
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(fake.createSteps).not.toHaveBeenCalled();

    finish();

    await waitFor(() => expect(fake.steps.goTo).toHaveBeenCalled());
  });

  it("starts with the scene that the reader is nearest to", async () => {
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (
      this: Element,
    ) {
      const top = this.closest("#passed") ? -3000 : 0;
      return { top, bottom: top + 600 } as DOMRect;
    });

    render(
      <>
        <div id="passed">{page}</div>
        <HowItWorks />
      </>,
    );
    await waitFor(() => expect(fake.createStreet).toHaveBeenCalled());

    const [steps, street] = [fake.createSteps, fake.createStreet].map(
      ({ mock }) => mock.invocationCallOrder[0]!,
    );
    expect(steps).toBeLessThan(street!);
  });

  it("carries on with the next scene when one cannot be drawn", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    fake.createStreet.mockRejectedValueOnce(new Error("no memory left"));

    const { container } = render(
      <>
        <PageStreet view="planner">Skyline</PageStreet>
        <HowItWorks />
      </>,
    );

    await waitFor(() => expect(fake.steps.goTo).toHaveBeenCalled());
    expect(canvasOf(container).dataset.street).toBe("drawing");
  });

  it("draws on a new canvas when a page that was put aside is shown again", async () => {
    const aside = (mode: "visible" | "hidden") => <Activity mode={mode}>{page}</Activity>;
    const { container, rerender } = render(aside("visible"));
    await whenReady(container);
    const first = canvasOf(container);

    rerender(aside("hidden"));
    expect(fake.street.dispose).toHaveBeenCalledTimes(1);
    rerender(aside("visible"));
    await whenReady(container);

    // The first canvas lost its context for good when its scene was put away.
    expect(canvasOf(container)).not.toBe(first);
    expect(fake.createStreet).toHaveBeenLastCalledWith(canvasOf(container), expect.anything());
  });

  it("leans with the mouse and comes back when it leaves", async () => {
    const { container } = render(page);
    await whenReady(container);
    const canvas = canvasOf(container);
    canvas.getBoundingClientRect = () => ({ left: 0, top: 0, width: 200, height: 100 }) as DOMRect;

    fireEvent.pointerMove(canvas, { clientX: 200, clientY: 50, pointerType: "mouse" });
    fireEvent.pointerLeave(canvas);

    const [[there], [back]] = fake.street.swing.mock.calls as unknown as [[number], [number]];
    expect(there).toBeGreaterThan(0);
    expect(back).toBeCloseTo(-there);
    expect(fake.street.leave).toHaveBeenCalled();
  });

  it("keeps still under the mouse for people who ask for less motion", async () => {
    fake.isReduced = true;
    const { container } = render(page);
    await whenReady(container, "still");

    fireEvent.pointerMove(canvasOf(container), { clientX: 9, clientY: 9, pointerType: "mouse" });

    expect(fake.street.swing).not.toHaveBeenCalled();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("does not lean under a finger, but answers a tap", async () => {
    const { container } = render(page);
    await whenReady(container);

    fireEvent.pointerMove(canvasOf(container), { clientX: 9, clientY: 9, pointerType: "touch" });
    fireEvent.click(canvasOf(container));

    expect(fake.street.swing).not.toHaveBeenCalled();
    expect(fake.street.poke).toHaveBeenCalledTimes(1);
  });

  it("can be paused and asked for a surprise with buttons", async () => {
    const user = userEvent.setup();
    const { container } = render(page);
    await whenReady(container);

    await user.click(screen.getByRole("button", { name: "Surprise me" }));
    await user.click(screen.getByRole("button", { name: "Pause the street" }));
    expect(fake.street.pokeNext).toHaveBeenCalledTimes(1);
    expect(fake.street.setAlive).toHaveBeenLastCalledWith(false);

    await user.click(screen.getByRole("button", { name: "Play the street" }));
    expect(fake.street.setAlive).toHaveBeenLastCalledWith(true);
  });
});

describe("StreetRide", () => {
  const ride = (fixed: number) => <StreetRide fixed={fixed} summary="The trip" skyline={null} />;

  it("tells the scene where the traveller is and what is repaired, and keeps the words", async () => {
    const { container, rerender } = render(ride(0));
    await whenReady(container);
    expect(fake.side.setFixed).toHaveBeenLastCalledWith(0);
    expect(fake.side.setRide).toHaveBeenCalledWith(expect.any(Number), 0);
    expect(fake.side.setRide.mock.calls[0]![0]).toBeGreaterThanOrEqual(HOME_X);

    rerender(ride(2));

    expect(fake.side.setFixed).toHaveBeenLastCalledWith(2);
    expect(screen.getByRole("img", { name: "The trip" })).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("leans with the mouse", async () => {
    const { container } = render(ride(0));
    await whenReady(container);

    fireEvent.pointerLeave(canvasOf(container));

    expect(fake.side.lean).toHaveBeenLastCalledWith(0, 0);
  });
});

describe("TripStreet", () => {
  it("sends the traveller farther with every choice", async () => {
    const { container, rerender } = render(
      <TripStreet hasStart={false} hasEnd={false} purpose="" />,
    );
    await whenReady(container);
    expect(fake.side.setTrip.mock.lastCall).toMatchObject([null, { start: false, end: false }]);

    rerender(<TripStreet hasStart hasEnd={false} purpose="" />);
    expect(fake.side.setTrip.mock.lastCall).toMatchObject([0, { start: true, end: false }]);

    rerender(<TripStreet hasStart hasEnd purpose="education" />);
    expect(fake.side.setTrip.mock.lastCall).toMatchObject([1, { start: true, end: true }]);
  });

  it("hands the scene the badge to keep over the building's sign", async () => {
    const { container } = render(<TripStreet hasStart hasEnd purpose="education" />);
    await whenReady(container);

    const { badge, kind } = fake.createSide.mock.calls[0]![1];
    expect(kind).toBe("trip");
    expect(badge.querySelector("img")).toBeInTheDocument();
  });
});

describe("RidePicture", () => {
  const picture = (
    <RidePicture lanes={[]} profileId="wheelchair">
      Street
    </RidePicture>
  );
  const tell = (isPlaying: boolean) =>
    act(() => fake.createRide.mock.calls[0]![1].onPlay(isPlaying));

  it("can be paused while it rides, and played once it has stopped", async () => {
    const { container } = render(picture);
    await whenReady(container);
    tell(true);

    await userEvent.click(screen.getByRole("button", { name: "Pause the trip" }));
    expect(fake.ride.setPlaying).toHaveBeenLastCalledWith(false);

    tell(false);
    await userEvent.click(screen.getByRole("button", { name: "Play the trip" }));
    expect(fake.ride.setPlaying).toHaveBeenLastCalledWith(true);
  });

  it("has nothing to pause with reduced motion", async () => {
    fake.isReduced = true;
    const { container } = render(picture);
    await whenReady(container, "still");

    expect(screen.queryByRole("button")).toBeNull();
  });
});

describe("HowItWorks", () => {
  const options = () => fake.createSteps.mock.calls[0]![1];
  const press = (name: string) => fireEvent.click(screen.getByRole("button", { name }));

  it("shows the scene what has been done, and what was done before it was there", async () => {
    const { container } = render(<HowItWorks />);
    press("Take the photo");
    await whenReady(container);
    expect(fake.steps.show.mock.lastCall).toMatchObject([{ photos: 1, isPinned: false }]);

    press("Drop the pin");

    expect(fake.steps.show.mock.lastCall).toMatchObject([{ photos: 1, isPinned: true }]);
  });

  it("walks to the step that the reader goes to", async () => {
    const { container } = render(<HowItWorks />);
    await whenReady(container);
    expect(fake.steps.goTo).toHaveBeenLastCalledWith(0);

    press("3 Plan");

    expect(fake.steps.goTo).toHaveBeenLastCalledWith(2);
  });

  it("tells the same story when something is done by hand in the picture", async () => {
    const { container } = render(<HowItWorks />);
    await whenReady(container);

    act(() => options().onAct({ kind: "photo" }));
    expect(screen.getByRole("button", { name: "Drop the pin" })).toBeInTheDocument();
    act(() => options().onAct({ kind: "pin" }));
    act(() => options().onAct({ kind: "decide", decision: "rejected" }));
    act(() => options().onAct({ kind: "budget", dollars: 250 }));

    expect(screen.getByText(/marked unverified/)).toBeInTheDocument();
    expect(screen.getByText(/Missing curb ramp: rejected/)).toBeInTheDocument();
    expect(screen.getByRole("slider")).toHaveValue("250");
  });

  it("hands over the words of each step, which lie over the picture on a phone", async () => {
    const { container } = render(<HowItWorks />);
    await whenReady(container);

    const headings = options().panels.map((panel: Element) => panel.querySelector("h3")!.innerHTML);
    expect(headings).toEqual([
      expect.stringContaining("Report"),
      expect.stringContaining("Verify"),
      expect.stringContaining("Plan"),
    ]);
  });

  it("lets a hand pick things up, carry them and let go", async () => {
    const { container } = render(<HowItWorks />);
    await whenReady(container);
    const canvas = canvasOf(container);
    const hold = vi.fn();
    Object.assign(canvas, { setPointerCapture: hold });
    canvas.getBoundingClientRect = () => ({ left: 0, top: 0, width: 200, height: 100 }) as DOMRect;
    const at = { clientX: 150, clientY: 25, pointerId: 7 };

    fireEvent.pointerMove(canvas, at);
    expect(fake.steps.point).toHaveBeenLastCalledWith(0.5, 0.5);
    expect(canvas).toHaveStyle({ cursor: "grab" });

    fireEvent.pointerDown(canvas, { ...at, button: 2 });
    expect(fake.steps.press).not.toHaveBeenCalled();
    fireEvent.pointerDown(canvas, { ...at, button: 0 });
    expect(fake.steps.press).toHaveBeenCalledWith(0.5, 0.5);
    expect(hold).toHaveBeenCalledWith(7);

    fireEvent.pointerUp(canvas, at);
    fireEvent.pointerCancel(canvas, at);
    fireEvent.pointerLeave(canvas, at);
    expect(
      [fake.steps.release, fake.steps.cancel, fake.steps.leave].map(({ mock }) => mock.calls),
    ).toEqual([[[]], [[]], [[]]]);
  });
});

describe("AccessPromises", () => {
  const shown = () => fake.promises.show.mock.lastCall as unknown as [Record<string, unknown>];

  it("shows in the picture what is done with the controls, and walks to them", async () => {
    const user = userEvent.setup();
    const { container } = render(<AccessPromises />);
    await whenReady(container);

    await user.click(screen.getByRole("button", { name: /Obstruction/ }));
    expect(shown()).toMatchObject([{ chosen: 2 }]);
    expect(fake.promises.goTo).toHaveBeenLastCalledWith(0);

    await user.tab();
    expect(shown()).toMatchObject([{ focused: 0 }]);
    expect(fake.promises.goTo).toHaveBeenLastCalledWith(1);
    await user.keyboard("{Enter}");
    expect(shown()).toMatchObject([{ lit: [false, false, false] }]);

    await user.click(screen.getByRole("switch", { name: "Take the color away" }));
    expect(canvasOf(container)).toHaveAttribute("data-grey");
  });

  it("shows on the page what is done in the picture", async () => {
    const { container } = render(<AccessPromises />);
    await whenReady(container);
    const { onAct } = fake.createPromises.mock.calls[0]![1];

    act(() => onAct({ kind: "choose", index: 1 }));
    act(() => onAct({ kind: "press", index: 2 }));
    act(() => onAct({ kind: "send" }));

    expect(screen.getByRole("button", { name: /One corner to the right/ })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByRole("button", { name: /Right house/ })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByText("Describe the barrier.")).toBeInTheDocument();
  });

  it("has a picture of each example only where 3D is not available", async () => {
    fake.hasChip = false;

    const { container } = render(<AccessPromises />);

    await waitFor(() =>
      container
        .querySelectorAll("img")
        .forEach((image) => expect(image).not.toHaveClass("pinned:hidden")),
    );
    expect(container.querySelectorAll("img")).toHaveLength(5);
    expect(screen.getByText(/The picture here is still/)).not.toHaveClass("pinned:hidden");
    expect(screen.queryByRole("button", { name: /traveler/ })).not.toBeInTheDocument();
  });
});
