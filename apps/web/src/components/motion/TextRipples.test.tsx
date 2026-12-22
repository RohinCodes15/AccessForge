import { render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TextRipples } from "./TextRipples";

vi.mock("next/navigation", () => ({ usePathname: () => "/report" }));

const observed: Element[] = [];

beforeEach(() => {
  observed.length = 0;
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      observe(element: Element) {
        observed.push(element);
      }
      unobserve() {}
      disconnect() {}
    },
  );
});
afterEach(() => {
  vi.unstubAllGlobals();
  document.body.replaceChildren();
});

describe("TextRipples", () => {
  it("leaves server-rendered text alone until React has taken it over", async () => {
    const main = document.createElement("main");
    main.innerHTML = "<h2>Still only HTML</h2><div></div>";
    document.body.append(main);

    render(
      <>
        <h2>Owned by React</h2>
        <TextRipples />
      </>,
      { container: main.querySelector("div")! },
    );

    await waitFor(() => expect(observed).toContain(screen.getByText("Owned by React")));
    expect(observed).not.toContain(screen.getByText("Still only HTML"));
  });

  it("does nothing when motion is reduced", async () => {
    vi.stubGlobal("matchMedia", () => ({ matches: true }));

    render(
      <main>
        <h2>Plain heading</h2>
        <TextRipples />
      </main>,
    );
    await new Promise((resolve) => setTimeout(resolve, 100));

    expect(observed).toEqual([]);
  });
});
