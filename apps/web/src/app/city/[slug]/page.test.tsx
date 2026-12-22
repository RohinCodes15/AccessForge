import { readdirSync } from "node:fs";
import { CITIES } from "@/lib/cities";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fakeMapControl, resetFakeMaplibre } from "@/test/fake-maplibre";
import { axeViolations } from "@/test/axe";
import Page, { generateStaticParams } from "./page";

vi.mock("maplibre-gl", () => import("@/test/fake-maplibre"));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NOT_FOUND");
  },
}));

const page = (slug: string) => Page({ params: Promise.resolve({ slug }) });

beforeEach(resetFakeMaplibre);

describe("City page", () => {
  it.each([
    ["dc", "Washington, DC", "Washington Union Station", [-77.04, 38.91]],
    ["seattle", "Seattle, WA", "Harborview Medical Center", [-122.33, 47.61]],
    ["fremont", "Fremont, CA", "Fremont Main Library", [-121.98, 37.55]],
  ])("/city/%s lists its places and flies the map there", async (slug, name, place, [lng, lat]) => {
    // Arrange
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const { container } = render(await page(slug));
    await waitFor(() => expect(fakeMapControl.instances).toHaveLength(1));
    const [map] = fakeMapControl.instances;

    // Act
    act(() => map.emit("load"));
    await userEvent.click(screen.getByRole("tab", { name: "Places" }));

    // Assert
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(name);
    expect(screen.getByRole("link", { name: place })).toBeInTheDocument();
    const picker = within(screen.getByRole("navigation", { name: "Choose a city" }));
    expect(picker.getAllByRole("link")).toHaveLength(CITIES.length);
    expect(picker.getByRole("link", { name })).toHaveAttribute("aria-current", "page");
    const [{ center }] = map.flyTo.mock.calls[0];
    expect(center[0]).toBeCloseTo(lng, 1);
    expect(center[1]).toBeCloseTo(lat, 1);
    // Nothing holds the camera in California or on the Fremont pilot streets.
    expect(map.options.maxBounds).toBeUndefined();
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(await axeViolations(container)).toEqual([]);
  });

  it("shows the barriers and places of a city that has no saved plan", async () => {
    render(await page("chicago"));

    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Chicago, IL");
    expect(screen.getByText(/Showing 601 of 601/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("tab", { name: "Places" }));
    expect(screen.getByRole("link", { name: "Roosevelt & Wolcott" })).toBeInTheDocument();
  });

  it("prerenders every city with a barrier file, and rejects other cities", async () => {
    const files = readdirSync("src/lib/city-barriers").map((file) => file.replace(".json", ""));

    expect(
      generateStaticParams()
        .map(({ slug }) => slug)
        .toSorted(),
    ).toEqual(files.toSorted());
    await expect(page("paris")).rejects.toThrow("NOT_FOUND");
  });
});
