import { render } from "@testing-library/react";
import { afterEach, describe, expect, test, vi } from "vitest";
import { CityLights } from "./CityLights";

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

describe("CityLights", () => {
  afterEach(() => vi.unstubAllGlobals());

  test("holds the crossing until it is on screen, out of the way of assistive technology", () => {
    // Arrange & Act: the shared stub never reports anything as in view.
    const { container } = render(<CityLights>skyline</CityLights>);

    // Assert
    expect(container.firstElementChild).toHaveClass("af-wait");
    expect(container.firstElementChild).toHaveAttribute("aria-hidden", "true");
  });

  test("plays once it is on screen", () => {
    // Arrange
    vi.stubGlobal("IntersectionObserver", InView);

    // Act
    const { container } = render(<CityLights>skyline</CityLights>);

    // Assert
    expect(container.firstElementChild).not.toHaveClass("af-wait");
  });
});
