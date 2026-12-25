import { vi } from "vitest";

// jsdom draws no 3D. These let a component build its scene, or not, as a browser would.

/** Says at once that everything it watches is in view. */
export class SeenObserver {
  constructor(private readonly report: IntersectionObserverCallback) {}
  observe(target: Element) {
    this.report([{ isIntersecting: true, target } as IntersectionObserverEntry], this as never);
  }
  unobserve() {}
  disconnect() {}
}

export const allowWebGl = (isAllowed: boolean) =>
  vi
    .spyOn(HTMLCanvasElement.prototype, "getContext")
    .mockReturnValue((isAllowed ? {} : null) as never);
