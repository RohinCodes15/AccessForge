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
    expect(picker.getAllByRole("link")).toHaveLength(9);
    expect(picker.getByRole("link", { name })).toHaveAttribute("aria-current", "page");
    const [{ center }] = map.flyTo.mock.calls[0];
    expect(center[0]).toBeCloseTo(lng, 1);
    expect(center[1]).toBeCloseTo(lat, 1);
    // Nothing holds the camera in California or on the Fremont pilot streets.
    expect(map.options.maxBounds).toBeUndefined();
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(await axeViolations(container)).toEqual([]);
  });

  it("prerenders exactly dc, seattle, and fremont, and rejects other cities", async () => {
    expect(generateStaticParams().map(({ slug }) => slug)).toEqual([
      "dc",
      "seattle",
      "fremont",
      "chicago",
      "st-louis",
      "columbus",
      "paterson",
      "pittsburgh",
      "teaneck",
    ]);
    await expect(page("paris")).rejects.toThrow("NOT_FOUND");
  });
});
