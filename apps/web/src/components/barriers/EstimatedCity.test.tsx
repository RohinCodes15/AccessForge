import { act, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fakeMapControl, resetFakeMaplibre } from "@/test/fake-maplibre";
import { EstimatedCity } from "./EstimatedCity";

const search = vi.hoisted(() => ({ params: new URLSearchParams() }));
vi.mock("next/navigation", () => ({ useSearchParams: () => search.params }));
vi.mock("maplibre-gl", () => import("@/test/fake-maplibre"));

const BOISE = {
  city_name: "Boise, Ada County, Idaho, 83702, United States",
  barriers: [
    {
      id: "node/1",
      barrier_type: "obstruction",
      lat: 43.61,
      lon: -116.2,
      reasons: ["wheelchair=no"],
    },
  ],
};

function answer(status: number, data: unknown = null) {
  const fetch = vi.fn().mockResolvedValue(new Response(JSON.stringify({ data }), { status }));
  vi.stubGlobal("fetch", fetch);
  return fetch;
}

beforeEach(() => {
  resetFakeMaplibre();
  search.params = new URLSearchParams({ city: "Boise" });
});
afterEach(() => vi.unstubAllGlobals());

describe("EstimatedCity", () => {
  it("shows the barriers under an Estimate badge", async () => {
    const fetch = answer(200, BOISE);

    render(<EstimatedCity />);

    expect(await screen.findByRole("heading", { level: 1, name: "Boise, Idaho" })).toBeVisible();
    expect(screen.getByText("Estimate")).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 3, name: "OpenStreetMap node 1" })).toBeVisible();
    expect(fetch).toHaveBeenCalledWith(
      "/api/cities/estimate?city=Boise&limit=5000",
      expect.anything(),
    );
    await waitFor(() => expect(fakeMapControl.instances).toHaveLength(1));
    act(() => fakeMapControl.instances[0].emit("load"));
  });

  it.each([
    [404, /No US city by that name/],
    [429, /Another city is being looked up/],
    [503, /OpenStreetMap could not be reached/],
  ])("says what went wrong on a %i", async (status, message) => {
    answer(status);

    render(<EstimatedCity />);

    expect(await screen.findByRole("alert")).toHaveTextContent(message);
  });

  it("says when nothing is tagged", async () => {
    answer(200, { ...BOISE, barriers: [] });

    render(<EstimatedCity />);

    expect(await screen.findByText(/No tagged barriers/)).toBeInTheDocument();
  });

  it("asks for nothing without a city", () => {
    search.params = new URLSearchParams();
    const fetch = answer(200, BOISE);

    render(<EstimatedCity />);

    expect(screen.getByText("No city was named.")).toBeInTheDocument();
    expect(fetch).not.toHaveBeenCalled();
  });
});
