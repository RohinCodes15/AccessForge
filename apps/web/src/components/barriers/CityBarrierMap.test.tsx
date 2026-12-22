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
import { SPREAD_ZOOM } from "./marker-layout";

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

beforeEach(() => {
  resetFakeMaplibre();
  // Zoomed out by default so thousands of city barriers cluster cleanly in the test DOM.
  fakeMapControl.zoom = 13;
});

describe("CityBarrierMap", () => {
  it.each(["dc", "seattle"])(
    "renders %s map and accessible paginated list",
    async (slug) => {
      const { container } = await renderCity(slug);
      const total = CITY_BARRIERS[slug].length;

      expect(screen.getByRole("status")).toHaveTextContent(
        `Showing ${total} of ${total} imported barriers.`,
      );
      expect(rowNames().length).toBeGreaterThan(0);
      expect(rowNames().length).toBeLessThanOrEqual(50);
      expect(await axeViolations(container)).toEqual([]);
    },
    15_000,
  );

  it("keeps the summary and list updated after filtering", async () => {
    // Arrange
    await renderCity("dc");
    const expectedRamps = CITY_BARRIERS.dc.filter(
      (barrier) => barrier.type === "missing_curb_ramp",
    ).length;

    // Act
    await userEvent.selectOptions(screen.getByLabelText("Barrier type"), "Missing curb ramp");

    // Assert
    expect(screen.getByRole("status")).toHaveTextContent(
      `Showing ${expectedRamps} of ${CITY_BARRIERS.dc.length} imported barriers.`,
    );
    expect(rowNames().length).toBe(Math.min(expectedRamps, 50));
  });

  it("groups overlapping markers when zoomed out, and a group zooms in", async () => {
    fakeMapControl.zoom = 13;
    await renderCity("seattle");
    const groups = screen.getAllByRole("button", { name: /barriers close together/ });
    const grouped = groups.reduce((sum, group) => sum + Number(group.textContent), 0);

    expect(grouped + markers().length).toBe(CITY_BARRIERS.seattle.length);
    await userEvent.click(groups[0]);

    expect(fakeMapControl.instances[0].easeTo).toHaveBeenCalledWith(
      expect.objectContaining({ zoom: expect.any(Number) }),
    );
  });

  it("closes the selected barrier and returns focus to where it was opened", async () => {
    await renderCity("seattle");
    const opener = screen.getAllByRole("button", { name: /^View details for/ })[0];
    await userEvent.click(opener);
    expect(screen.getByText("Selected barrier")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Close barrier details" }));

    expect(screen.queryByText("Selected barrier")).not.toBeInTheDocument();
    expect(opener).toHaveFocus();
  });

  it("closes with Escape while focus is still on the marker", async () => {
    fakeMapControl.zoom = SPREAD_ZOOM;
    await renderCity("seattle");
    await userEvent.click(markers()[0]);
    expect(screen.getByText("Selected barrier")).toBeInTheDocument();

    await userEvent.keyboard("{Escape}");

    expect(screen.queryByText("Selected barrier")).not.toBeInTheDocument();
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
    fakeMapControl.zoom = SPREAD_ZOOM;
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
  type Feature = {
    properties: {
      label_id: number;
      label_type: string;
      severity: number | null;
      correct: boolean | null;
    };
  };

  // Fails when data/barriers/ changes without rerunning scripts/build-city-barriers.mjs.
  it.each(["dc", "seattle"])("holds every usable barrier label for %s", (slug) => {
    // Arrange
    const raw = JSON.parse(readFileSync(`../../data/barriers/${slug}_barriers.geojson`, "utf8"));

    // Act
    const expected = (raw.features as Feature[])
      .filter(({ properties }) => properties.correct !== false)
      .filter(
        ({ properties }) =>
          ["NoCurbRamp", "Obstacle", "SurfaceProblem", "NoSidewalk"].includes(
            properties.label_type,
          ) ||
          (properties.label_type === "CurbRamp" &&
            typeof properties.severity === "number" &&
            properties.severity >= 3),
      )
      .map(({ properties }) => `project-sidewalk-${slug}-${properties.label_id}`);

    // Assert
    expect(CITY_BARRIERS[slug].map(({ id }) => id)).toEqual(expected);
    expect(CITY_BARRIERS[slug].every(({ state }) => state === "unverified")).toBe(true);
  });
});
