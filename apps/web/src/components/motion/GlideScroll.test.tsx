import { render, waitFor } from "@testing-library/react";
import { Activity } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GlideScroll } from "./GlideScroll";

const { startGlide, stopGlide } = vi.hoisted(() => {
  const stopGlide = vi.fn();
  return { startGlide: vi.fn(() => stopGlide), stopGlide };
});
vi.mock("./glide", () => ({ startGlide }));

const useDevice = (...matching: readonly string[]) =>
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: matching.includes(query),
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
const FINE = "(pointer: fine)";

beforeEach(() => vi.clearAllMocks());
afterEach(() => vi.unstubAllGlobals());

describe("GlideScroll", () => {
  it("glides for a mouse or trackpad until the page is put aside", async () => {
    useDevice(FINE);
    const page = (mode: "visible" | "hidden") => (
      <Activity mode={mode}>
        <GlideScroll />
      </Activity>
    );
    const { rerender } = render(page("visible"));
    await waitFor(() => expect(startGlide).toHaveBeenCalledTimes(1));

    rerender(page("hidden"));
    expect(stopGlide).toHaveBeenCalledTimes(1);

    rerender(page("visible"));
    await waitFor(() => expect(startGlide).toHaveBeenCalledTimes(2));
  });

  it.each([
    ["on a phone, which scrolls smoothly by itself", []],
    ["for people who ask for less motion", [FINE, "(prefers-reduced-motion: reduce)"]],
  ])("leaves scrolling alone %s", async (_, device) => {
    useDevice(...device);
    render(<GlideScroll />);
    await new Promise((resolve) => setTimeout(resolve, 50));

    expect(startGlide).not.toHaveBeenCalled();
  });

  it("does not start on a page that was left while it was loading", async () => {
    useDevice(FINE);
    render(<GlideScroll />).unmount();
    await new Promise((resolve) => setTimeout(resolve, 50));

    expect(startGlide).not.toHaveBeenCalled();
  });
});
