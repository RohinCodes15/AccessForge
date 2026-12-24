import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach } from "vitest";

afterEach(cleanup);

// jsdom has no IntersectionObserver; Motion's whileInView needs one. Elements stay
// at their initial state in tests, which is fine: tests assert content, not motion.
class IntersectionObserverStub implements IntersectionObserver {
  readonly root = null;
  readonly rootMargin = "";
  readonly thresholds: readonly number[] = [];
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
  takeRecords(): IntersectionObserverEntry[] {
    return [];
  }
}

if (!("IntersectionObserver" in globalThis)) {
  Object.defineProperty(globalThis, "IntersectionObserver", {
    value: IntersectionObserverStub,
    writable: true,
    // Configurable so a test can swap in an observer that reports what scrolled into view.
    configurable: true,
  });
}

// jsdom has no ResizeObserver either; the site bar uses one to place its sliding indicator.
class ResizeObserverStub implements ResizeObserver {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}

if (!("ResizeObserver" in globalThis)) {
  Object.defineProperty(globalThis, "ResizeObserver", {
    value: ResizeObserverStub,
    writable: true,
    configurable: true,
  });
}

// Nor can jsdom animate an element (and tests that run in Node have none). A test that cares about the motion puts in its own.
if (typeof Element !== "undefined" && !("animate" in Element.prototype)) {
  Object.defineProperty(Element.prototype, "animate", {
    value: () => ({ cancel: () => {} }),
    writable: true,
    configurable: true,
  });
}
