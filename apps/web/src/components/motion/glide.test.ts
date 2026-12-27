import type { LenisOptions, VirtualScrollData } from "lenis";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { startGlide } from "./glide";

// What the page tells the scroll library, and when it takes over from it. How the page then moves
// is checked in a browser: e2e/smooth-scroll.spec.ts.

const fake = vi.hoisted(() => ({
  options: {} as LenisOptions,
  isScrolling: false as "smooth" | "native" | false,
  isLocked: false,
  animatedScroll: 0,
  targetScroll: 0,
  lock: () => void (fake.isLocked = true),
  unlock: () => void (fake.isLocked = false),
  reset: vi.fn(),
  destroy: vi.fn(),
}));
vi.mock("lenis", () => ({
  default: function Lenis(options: LenisOptions) {
    return Object.assign(fake, { options });
  },
}));

const HEIGHT = 800;
/** The story starts here, and has played here. */
const STORY = { from: 2000, to: 5000, seconds: 6 };

function addStory({ from, to, seconds } = STORY): void {
  const story = document.createElement("div");
  story.dataset.paced = String(seconds);
  story.getBoundingClientRect = () =>
    ({ top: from - window.scrollY, bottom: to + HEIGHT - window.scrollY }) as DOMRect;
  document.body.append(story);
}
const turnWheel = (deltaY: number, timeStamp = 0, more: Partial<WheelEvent> = {}) => {
  const event = new Event(more.type ?? "wheel");
  for (const [key, value] of Object.entries({ timeStamp, ctrlKey: more.ctrlKey ?? false }))
    Object.defineProperty(event, key, { value });
  const data = { deltaX: more.deltaX ?? 0, deltaY, event } as VirtualScrollData;
  const isTaken = fake.options.virtualScroll!(data);
  return { isTaken, goal: fake.isLocked ? null : fake.targetScroll + data.deltaY };
};
const standAt = (y: number, isScrolling: typeof fake.isScrolling = false) => {
  vi.stubGlobal("scrollY", y);
  Object.assign(fake, { animatedScroll: y, targetScroll: y, isScrolling });
};

let stop: () => void;
beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal("innerHeight", HEIGHT);
  fake.isLocked = false;
  standAt(0);
  stop = startGlide();
});
afterEach(() => {
  stop();
  document.body.replaceChildren();
  vi.unstubAllGlobals();
});

describe("The glide", () => {
  it("takes the wheel as it comes where there is no story", () => {
    expect(turnWheel(400)).toEqual({ isTaken: true, goal: 400 });
    expect(fake.options.duration).toBeUndefined();
  });

  it("scrolls freely again after a story", () => {
    addStory();
    standAt(STORY.from);
    turnWheel(100);
    expect(fake.options.duration).toBeCloseTo(STORY.seconds);

    standAt(9000);
    expect(turnWheel(100, 1000).goal).toBe(9100);
    expect(fake.options.duration).toBeUndefined();
  });

  describe("at a story", () => {
    beforeEach(() => {
      addStory();
      standAt(STORY.from);
      expect(turnWheel(20, 1000).goal).toBe(STORY.to);
      standAt(3000, "smooth");
    });

    it.each([
      ["a hard flick", 4000],
      ["a flick back", -4000],
    ])("takes no notice of %s while it plays", (_, deltaY) => {
      expect(turnWheel(deltaY, 3000).goal).toBeNull();
      expect(turnWheel(deltaY, 6000).goal).toBeNull();
    });

    describe("that has played", () => {
      beforeEach(() => {
        turnWheel(60, 7000);
        standAt(STORY.to);
      });

      it("holds what is left of the flick", () => {
        expect(turnWheel(50, 7100).goal).toBeNull();
        expect(turnWheel(30, 7200).goal).toBeNull();
      });

      it("goes on with the next flick, however gently it starts", () => {
        expect(turnWheel(3, 7400).goal).toBeNull();
        expect(turnWheel(4, 7416).goal).toBeNull();
        expect(turnWheel(6, 7432).goal).toBe(STORY.to + HEIGHT);
      });

      it("knows the next flick by its push when the last one still fades out", () => {
        expect(turnWheel(20, 7100).goal).toBeNull();
        expect(turnWheel(90, 7116).goal).toBe(STORY.to + HEIGHT);
      });

      it("goes on for someone who never lets go of the wheel", () => {
        const goals = Array.from(
          { length: 30 },
          (_, turn) => turnWheel(60, 7100 + turn * 100).goal,
        );

        expect(goals.findIndex((goal) => goal !== null)).toBe(21);
      });

      it("goes back at once with someone who turns around", () => {
        expect(turnWheel(-60, 7100).goal).toBe(STORY.from);
      });

      it("takes no notice of fingers that come to rest", () => {
        expect(turnWheel(-2, 7100).goal).toBeNull();
        expect(turnWheel(-2, 7400).goal).toBeNull();
      });
    });
  });

  it("does not count the stories of a page that was put aside", () => {
    addStory({ from: 100, to: 100 - HEIGHT, seconds: 6 });

    expect(turnWheel(400).goal).toBe(400);
  });

  it.each([
    ["a swipe sideways", 3, { deltaX: 40 }],
    ["a pinch", 40, { ctrlKey: true }],
    ["a wheel that has come to rest", 0, {}],
    ["a finger", 40, { type: "touchmove" }],
  ])("leaves %s to the browser", (_, deltaY, more) => {
    addStory();
    standAt(STORY.from);

    expect(turnWheel(deltaY, 0, more).isTaken).toBe(false);
  });

  it("does not scroll the page behind an open dialog", () => {
    const { prevent } = fake.options;

    expect(prevent!(document.createElement("dialog"))).toBe(true);
    expect(prevent!(document.createElement("div"))).toBe(false);
  });

  it.each(["pointerdown", "keydown"])("ends at once on %s", (type) => {
    window.dispatchEvent(new Event(type));

    expect(fake.reset).toHaveBeenCalledTimes(1);
  });

  it("gives way when something else moves the page, and not to its own steps", () => {
    standAt(500);
    fake.animatedScroll = 500.6;
    window.dispatchEvent(new Event("scroll"));
    expect(fake.reset).not.toHaveBeenCalled();

    vi.stubGlobal("scrollY", 1500);
    window.dispatchEvent(new Event("scroll"));
    expect(fake.reset).toHaveBeenCalledTimes(1);
  });

  it("stops listening when the page is left", () => {
    stop();
    window.dispatchEvent(new Event("keydown"));

    expect(fake.destroy).toHaveBeenCalledTimes(1);
    expect(fake.reset).not.toHaveBeenCalled();
  });
});
