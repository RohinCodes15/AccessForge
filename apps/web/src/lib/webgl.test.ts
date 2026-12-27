import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { noteMotion, whenScrollRests, whenStill } from "./webgl";

const RENDERER = 0x9246;
const drawWith = (name: string | null) =>
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(
    (name === null
      ? null
      : {
          getExtension: (extension: string) =>
            extension === "WEBGL_debug_renderer_info"
              ? { UNMASKED_RENDERER_WEBGL: RENDERER }
              : null,
          getParameter: (parameter: number) => (parameter === RENDERER ? name : null),
        }) as never,
  );
afterEach(() => vi.restoreAllMocks());

describe("Heavy work", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it("waits until the page has stopped scrolling", () => {
    const work = vi.fn();
    window.dispatchEvent(new Event("scroll"));
    whenStill(work);
    vi.advanceTimersByTime(80);
    window.dispatchEvent(new Event("scroll"));
    vi.advanceTimersByTime(100);
    expect(work).not.toHaveBeenCalled();

    vi.advanceTimersByTime(100);
    expect(work).toHaveBeenCalledTimes(1);
  });

  it("waits until a picture has come to rest too", () => {
    const work = vi.fn();
    vi.advanceTimersByTime(300);
    noteMotion();
    whenStill(work);
    vi.advanceTimersByTime(100);
    expect(work).not.toHaveBeenCalled();

    vi.advanceTimersByTime(100);
    expect(work).toHaveBeenCalledTimes(1);
  });

  it("lets what the reader asks for go ahead while only a picture moves", () => {
    const answer = vi.fn();
    vi.advanceTimersByTime(300);
    noteMotion();
    whenScrollRests(answer);
    vi.advanceTimersByTime(50);
    expect(answer).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["goes ahead at a story that has no picture yet", "drawing", 0],
    ["waits on the way to it", "drawing", 50, false],
    ["waits once its picture is there", "moving", 0, false],
  ])("%s", (_, state, top, goesAhead = true) => {
    document.body.innerHTML = `<div data-paced="9"><canvas data-street="${state}"></canvas></div>`;
    vi.spyOn(document.body.firstElementChild!, "getBoundingClientRect").mockReturnValue({
      top,
      bottom: 3000,
    } as DOMRect);
    const work = vi.fn();
    vi.advanceTimersByTime(1000);
    window.dispatchEvent(new Event("scroll"));
    whenStill(work);
    vi.advanceTimersByTime(50);
    document.body.replaceChildren();

    expect(work).toHaveBeenCalledTimes(goesAhead ? 1 : 0);
  });

  it("can be called off", () => {
    const work = vi.fn();
    whenStill(work)();
    vi.advanceTimersByTime(500);

    expect(work).not.toHaveBeenCalled();
  });
});

describe("What this browser can draw in 3D", () => {
  // The answer is kept for as long as the page is open, so each test opens a new one.
  const openPage = () => {
    vi.resetModules();
    return import("./webgl");
  };

  it.each([
    ["ANGLE (Apple, ANGLE Metal Renderer: Apple M3)", true, true],
    ["ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device), SwiftShader driver)", true, false],
    ["llvmpipe (LLVM 15.0.7, 256 bits)", true, false],
    [null, false, false],
  ])("%s", async (name, canDraw, isFast) => {
    drawWith(name);
    const { canDrawWebGl, hasGraphicsChip } = await openPage();

    expect(canDrawWebGl()).toBe(canDraw);
    expect(hasGraphicsChip()).toBe(isFast);
  });

  it("does not throw where asking for a context does", async () => {
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(() => {
      throw new Error("blocked");
    });

    expect((await openPage()).canDrawWebGl()).toBe(false);
  });

  it("asks only once, unless there was no context to ask", async () => {
    const { canDrawWebGl, hasGraphicsChip } = await openPage();
    drawWith(null);
    expect(canDrawWebGl()).toBe(false);

    const asked = drawWith("ANGLE (Apple, ANGLE Metal Renderer: Apple M3)");
    asked.mockClear();
    expect([canDrawWebGl(), hasGraphicsChip(), hasGraphicsChip()]).toEqual([true, true, true]);
    expect(asked).toHaveBeenCalledTimes(1);
  });
});
