import { readFileSync } from "node:fs";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SOURCE_CODES, SOURCE_LABELS, type Barrier } from "@/lib/barriers";
import { CITY_BARRIERS } from "@/lib/city-barriers";
import { findCity } from "@/lib/cities";
import { axeViolations } from "@/test/axe";
import { fakeMapControl, resetFakeMaplibre } from "@/test/fake-maplibre";
import { BarrierExplorer } from "./BarrierExplorer";
import { CityBarrierMap } from "./CityBarrierMap";

vi.mock("maplibre-gl", () => import("@/test/fake-maplibre"));

async function loadMap() {
  await waitFor(() => expect(fakeMapControl.instances).toHaveLength(1));
  act(() => fakeMapControl.instances[0].emit("load"));
}

async function renderCity(slug: string) {
  const view = render(<CityBarrierMap slug={slug} center={findCity(slug)!.center} />);
  await loadMap();
  return view;
}

const markers = () =>
  screen.queryAllByRole("button").filter((button) => button.dataset.barrierId !== undefined);
const rows = () =>
  within(screen.getByRole("region", { name: "List of barriers" })).queryAllByRole("heading", {
    level: 3,
  });
// A marker's accessible name starts with the barrier's name, which heads its list row.
const markerNames = () => markers().map((marker) => marker.ariaLabel!.split(".")[0]);
const rowNames = () => rows().map((row) => row.textContent);

beforeEach(resetFakeMaplibre);

describe("CityBarrierMap", () => {
  it.each(["dc", "seattle"])("lists exactly the barriers on the %s map", async (slug) => {
    const { container } = await renderCity(slug);

    expect(markerNames()).toHaveLength(CITY_BARRIERS[slug].length);
    expect(markerNames()).toEqual(rowNames());
    expect(await axeViolations(container)).toEqual([]);
  });

  it("keeps the map and list equal after filtering", async () => {
    // Arrange
    await renderCity("dc");

    // Act
    await userEvent.selectOptions(screen.getByLabelText("Barrier type"), "Missing curb ramp");

    // Assert
    expect(markerNames()).toHaveLength(8);
    expect(markerNames()).toEqual(rowNames());
  });

  it("says so when a city has no barrier data", async () => {
    await renderCity("fremont");

    expect(screen.getByText(/No imported barrier data for this city yet/)).toBeInTheDocument();
    expect(markers()).toHaveLength(0);
  });
});

describe("Barrier sources", () => {
  const SOURCES = ["project_sidewalk", "city_record", "open_map_data", "community_report"] as const;
  const barriers: readonly Barrier[] = SOURCES.map((source, index) => ({
    ...CITY_BARRIERS.dc[index],
    source,
  }));

  it("names every source in text on both the marker and the list row", async () => {
    // Arrange & Act
    render(<BarrierExplorer barriers={barriers} />);
    await loadMap();

    // Assert
    expect(SOURCES.map((source) => SOURCE_LABELS[source])).toEqual([
      "Project Sidewalk",
      "City data",
      "OSM inferred",
      "Community",
    ]);
    expect(new Set(Object.values(SOURCE_CODES)).size).toBe(Object.keys(SOURCE_LABELS).length);
    SOURCES.forEach((source, index) => {
      expect(markers()[index]).toHaveAccessibleName(
        expect.stringContaining(`Source: ${SOURCE_CODES[source]}, ${SOURCE_LABELS[source]}.`),
      );
      // Visible on the pin itself, beside the status symbol.
      expect(markers()[index].querySelector("[data-code]")).toHaveAttribute(
        "data-code",
        SOURCE_CODES[source],
      );
      const row = rows()[index].closest("li")!;
      expect(row).toHaveTextContent(`${SOURCE_CODES[source]}${SOURCE_LABELS[source]}`);
    });
  });
});

describe("Imported city data", () => {
  type Feature = { properties: { label_id: number; label_type: string; correct: boolean | null } };

  // Fails when data/barriers/ changes without rerunning scripts/build-city-barriers.mjs.
  it.each(["dc", "seattle"])("holds every usable barrier label for %s, and no ramps", (slug) => {
    // Arrange
    const raw = JSON.parse(readFileSync(`../../data/barriers/${slug}_barriers.geojson`, "utf8"));

    // Act
    const expected = (raw.features as Feature[])
      .filter(({ properties }) => !["CurbRamp", "Other"].includes(properties.label_type))
      .filter(({ properties }) => properties.correct !== false)
      .map(({ properties }) => `project-sidewalk-${slug}-${properties.label_id}`);

    // Assert
    expect(CITY_BARRIERS[slug].map(({ id }) => id)).toEqual(expected);
    expect(CITY_BARRIERS[slug].every(({ state }) => state === "unverified")).toBe(true);
  });
});
