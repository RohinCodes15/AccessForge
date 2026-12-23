import { readdirSync, readFileSync } from "node:fs";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SOURCE_CODES, SOURCE_LABELS, type Barrier } from "@/lib/barriers";
import { CITY_BARRIERS } from "@/test/city-barriers";
import { findCity } from "@/lib/cities";
import { loadCityRows } from "@/lib/city-rows";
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
  const view = render(<CityBarrierMap city={findCity(slug)!} rows={await loadCityRows(slug)} />);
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
  // Close enough that every barrier has its own marker.
  fakeMapControl.zoom = SPREAD_ZOOM;
});

/** axe reads every row of the longest list, which takes seconds on a busy computer. */
const AXE_TIMEOUT_MS = 20_000;

describe("CityBarrierMap", () => {
  it("colours the barriers by equity score only while the switch is on", async () => {
    const { container } = await renderCity("dc");
    const wrapper = () => container.querySelector('[data-color-by="equity"]');

    expect(wrapper()).toBeNull();
    expect(markers().every((marker) => /^[1-5]$/.test(marker.dataset.equity!))).toBe(true);
    expect(markers()[0].ariaLabel).toMatch(/Modeled equity score: \d\.\d\d\./);

    await userEvent.click(screen.getByRole("switch", { name: "Color by equity score" }));

    expect(wrapper()).not.toBeNull();
    expect(screen.getByRole("list", { name: "Equity score colors" })).toBeInTheDocument();
  });

  it.each(["dc", "seattle"])(
    "lists exactly the barriers on the %s map",
    async (slug) => {
      const { container } = await renderCity(slug);

      expect(markerNames()).toHaveLength(CITY_BARRIERS[slug].length);
      expect(markerNames()).toEqual(rowNames());
      expect(await axeViolations(container)).toEqual([]);
    },
    AXE_TIMEOUT_MS,
  );

  it(
    "counts every Fremont barrier on the map, where so many are grouped",
    async () => {
      const { container } = await renderCity("fremont");

      const grouped = [...document.querySelectorAll(".af-cluster")].map((item) =>
        Number(item.textContent),
      );
      const total = CITY_BARRIERS.fremont!.length;
      expect(grouped.reduce((sum, count) => sum + count, markers().length)).toBe(total);
      expect(screen.getByText(new RegExp(`Showing ${total} of ${total}`))).toBeInTheDocument();
      expect(await axeViolations(container)).toEqual([]);
    },
    AXE_TIMEOUT_MS,
  );

  it("shows every barrier as soon as the style arrives, before any flight", async () => {
    // Arrange
    render(<CityBarrierMap city={findCity("dc")!} rows={await loadCityRows("dc")} />);
    await waitFor(() => expect(fakeMapControl.instances).toHaveLength(1));
    const [map] = fakeMapControl.instances;

    // Act
    act(() => map.emit("style.load"));

    // Assert
    expect(map.flyTo).not.toHaveBeenCalled();
    expect(screen.queryByText("Loading map…")).not.toBeInTheDocument();
    expect(markerNames()).toHaveLength(CITY_BARRIERS.dc.length);
  });

  it("keeps the city loaded and the camera still when the flight is interrupted", async () => {
    // Arrange
    fakeMapControl.zoom = undefined;
    render(<CityBarrierMap city={findCity("dc")!} rows={await loadCityRows("dc")} />);
    await loadMap();
    const [map] = fakeMapControl.instances;
    expect(map.flyTo).toHaveBeenCalledWith(expect.objectContaining({ duration: 2000 }));
    expect(screen.getByRole("button", { name: "Skip animation" })).toBeInTheDocument();

    // Act: a drag stops the camera part of the way down.
    fakeMapControl.zoom = 12.3;
    act(() => map.emit("moveend"));
    act(() => map.emit("movestart", { originalEvent: new Event("mousemove") }));
    act(() => map.emit("moveend"));

    // Assert
    expect(screen.queryByRole("button", { name: "Skip animation" })).not.toBeInTheDocument();
    // Far out, most are grouped behind a number, but every barrier is counted.
    const grouped = [...document.querySelectorAll(".af-cluster")].map((item) =>
      Number(item.textContent),
    );
    expect(
      grouped.reduce(
        (sum, count) => sum + count,
        document.querySelectorAll("[data-barrier-id]").length,
      ),
    ).toBe(CITY_BARRIERS.dc.length);
    expect(rows()).toHaveLength(CITY_BARRIERS.dc.length);
    expect(map.flyTo).toHaveBeenCalledOnce();
    [map.jumpTo, map.easeTo, map.fitBounds, map.setMaxBounds].forEach((move) =>
      expect(move).not.toHaveBeenCalled(),
    );
  });

  it("keeps the map and list equal after filtering", async () => {
    // Arrange
    await renderCity("dc");

    // Act
    await userEvent.click(screen.getByRole("radio", { name: "Missing curb ramp" }));

    // Assert
    expect(markerNames()).toHaveLength(8);
    expect(markerNames()).toEqual(rowNames());
  });

  it("groups overlapping markers when zoomed out, and a group zooms in", async () => {
    fakeMapControl.zoom = 13;
    await renderCity("seattle");
    const groups = screen.getAllByRole("button", { name: /barriers close together/ });
    const grouped = groups.reduce((sum, group) => sum + Number(group.textContent), 0);

    expect(grouped + markers().length).toBe(CITY_BARRIERS.seattle.length);
    await userEvent.click(groups[0]);

    expect(fakeMapControl.instances[0].easeTo).toHaveBeenCalledWith(
      expect.objectContaining({ zoom: 15 }),
    );
  });

  it("closes the selected barrier and returns focus to where it was opened", async () => {
    await renderCity("seattle");
    const opener = screen.getAllByRole("button", { name: /^View details for/ })[0];
    await userEvent.click(opener);
    expect(screen.getByText(/^Selected barrier/)).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Close barrier details" }));

    expect(screen.queryByText(/^Selected barrier/)).not.toBeInTheDocument();
    expect(opener).toHaveFocus();
  });

  it("closes with Escape while focus is still on the marker", async () => {
    await renderCity("seattle");
    await userEvent.click(markers()[0]);
    expect(screen.getByText(/^Selected barrier/)).toBeInTheDocument();

    await userEvent.keyboard("{Escape}");

    expect(screen.queryByText(/^Selected barrier/)).not.toBeInTheDocument();
  });

  it("says where each city's barriers come from, and that nobody checked them", async () => {
    // Arrange & Act
    await renderCity("fremont");

    // Assert
    const [credit] = screen.getAllByRole("link", { name: /OpenStreetMap/ });
    expect(credit).toHaveAttribute("href", expect.stringContaining("openstreetmap.org"));
    expect(screen.getByText(/has not checked these barriers/)).toBeInTheDocument();
  });

  it("keeps places and the map key one tab away, with the map still in view", async () => {
    // Arrange
    const user = userEvent.setup();
    await renderCity("dc");
    expect(screen.queryByRole("switch", { name: /Healthcare/ })).not.toBeInTheDocument();

    // Act
    await user.click(screen.getByRole("tab", { name: "Places" }));

    // Assert
    expect(screen.getByRole("tabpanel", { name: "Places" })).toBeVisible();
    expect(markers()).toHaveLength(CITY_BARRIERS.dc.length);
    await user.keyboard("{ArrowRight}");
    expect(screen.getByRole("tab", { name: "Map key" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tabpanel", { name: "Map key" })).toHaveTextContent(
      "Missing curb ramp",
    );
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
    render(<BarrierExplorer barriers={barriers} header={<h1>Test city</h1>} />);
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

  const FOLDER = "../../data/barriers";
  const files = readdirSync(FOLDER)
    .filter((file) => /json$/.test(file))
    .map((file) => ({
      slug: file.replace(/(_barriers)?\.(geo)?json$/, ""),
      raw: JSON.parse(readFileSync(`${FOLDER}/${file}`, "utf8")),
    }));

  // These fail when data/barriers/ changes without rerunning scripts/build-city-data.mjs.
  it.each(files)("$slug has a page of its own", ({ slug }) => {
    expect(findCity(slug)?.barrierCount).toBe(CITY_BARRIERS[slug]!.length);
  });

  it.each(files.filter(({ raw }) => raw.features))(
    "holds every usable barrier label for $slug, and no ramps",
    ({ slug, raw }) => {
      // Act
      const expected = (raw.features as Feature[])
        .filter(({ properties }) => !["CurbRamp", "Other"].includes(properties.label_type))
        .filter(({ properties }) => properties.correct !== false)
        .map(({ properties }) => `project-sidewalk-${slug}-${properties.label_id}`);

      // Assert
      expect(CITY_BARRIERS[slug].map(({ id }) => id)).toEqual(expected);
      expect(CITY_BARRIERS[slug].every(({ state }) => state === "unverified")).toBe(true);
    },
  );
});
