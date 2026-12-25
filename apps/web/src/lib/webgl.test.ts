import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { canDrawWebGl, hasGraphicsChip, noteMotion, whenStill } from "./webgl";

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
    noteMotion();
    whenStill(work);
    vi.advanceTimersByTime(100);
    expect(work).not.toHaveBeenCalled();

    vi.advanceTimersByTime(100);
    expect(work).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["goes ahead at a story that holds the page and has no picture yet", "9 0 1 0.5", "drawing", 0],
    ["waits on the way to it", "9 0 1 0.5", "drawing", 50, false],
    ["waits once its picture is there", "9 0 1 0.5", "moving", 0, false],
    ["waits at a story that scrolls with the page", "6 0.75 0.75", "drawing", 0, false],
  ])("%s", (_, pace, state, top, goesAhead = true) => {
    document.body.innerHTML = `<div data-paced="${pace}"><canvas data-street="${state}"></canvas></div>`;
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
  it.each([
    ["ANGLE (Apple, ANGLE Metal Renderer: Apple M3)", true, true],
    ["ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device), SwiftShader driver)", true, false],
    ["llvmpipe (LLVM 15.0.7, 256 bits)", true, false],
    [null, false, false],
  ])("%s", (name, canDraw, isFast) => {
    drawWith(name);

    expect(canDrawWebGl()).toBe(canDraw);
    expect(hasGraphicsChip()).toBe(isFast);
  });

  it("does not throw where asking for a context does", () => {
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(() => {
      throw new Error("blocked");
    });

    expect(canDrawWebGl()).toBe(false);
  });
});
