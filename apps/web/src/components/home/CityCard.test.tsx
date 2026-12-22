import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { CityOption } from "@/lib/city-search";
import { fakeMapControl, resetFakeMaplibre } from "@/test/fake-maplibre";
import { CityCard } from "./CityCard";

vi.mock("maplibre-gl", () => import("@/test/fake-maplibre"));

const CITY: CityOption = {
  slug: "dc",
  name: "Washington, DC",
  region: "District of Columbia",
  detail: "mapped barriers",
  barrierCount: 2,
  places: [],
  center: { lng: -77.03, lat: 38.9 },
  points: [
    [-77.03, 38.9],
    [-77.02, 38.91],
  ],
  plan: {
    radius: 100,
    zoom: 1.2,
    dots: [
      [0, 0],
      [42, -60],
    ],
  },
};

beforeEach(resetFakeMaplibre);

describe("CityCard", () => {
  it("links to the city and plots each barrier inside the picture", () => {
    const { container } = render(<CityCard city={CITY} />);

    expect(
      screen.getByRole("link", { name: /^Washington, DC\s*2\s*mapped barriers$/ }),
    ).toHaveAttribute("href", "/city/dc");
    const dots = [...container.querySelectorAll("[data-dot]")];
    expect(dots.map((dot) => [dot.getAttribute("cx"), dot.getAttribute("cy")])).toEqual([
      ["0", "0"],
      ["42", "-60"],
    ]);
  });

  it("lights up while its city stands behind the headline", () => {
    const { container, rerender } = render(<CityCard city={CITY} />);
    expect(container.querySelector("[data-lit]")).toBeNull();

    rerender(<CityCard city={CITY} isLit />);

    expect(container.querySelector("[data-lit]")).toContainElement(screen.getByRole("link"));
  });

  it("asks for its city to be shown when the keyboard reaches it", () => {
    const onPreview = vi.fn();
    render(<CityCard city={CITY} onPreview={onPreview} />);

    fireEvent.focus(screen.getByRole("link"));

    expect(onPreview).toHaveBeenCalledOnce();
  });

  it("opens the live map for a mouse", async () => {
    render(<CityCard city={CITY} />);
    expect(fakeMapControl.instances).toHaveLength(0);

    fireEvent.pointerEnter(screen.getByRole("link"), { pointerType: "mouse" });

    await waitFor(() => expect(fakeMapControl.instances).toHaveLength(1));
  });

  it("does not load a map for a touch, which opens the city at once", async () => {
    render(<CityCard city={CITY} />);

    fireEvent.pointerEnter(screen.getByRole("link"), { pointerType: "touch" });
    await new Promise((resolve) => setTimeout(resolve, 100));

    expect(fakeMapControl.instances).toHaveLength(0);
  });
});
