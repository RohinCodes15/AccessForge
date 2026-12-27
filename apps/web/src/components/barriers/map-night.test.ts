import type { Map as MapLibreMap } from "maplibre-gl";
import { describe, expect, it, vi } from "vitest";
import { nightPaint, paintNight } from "./map-night";

const ROAD = { id: "road_minor", type: "line", source: "tiles", "source-layer": "transportation" };

function fakeStyle(layers: readonly object[]) {
  return {
    getStyle: () => ({ layers }),
    setPaintProperty: vi.fn(),
    setLayoutProperty: vi.fn(),
    addLayer: vi.fn(),
  };
}

describe("nightPaint", () => {
  it("lights main roads and leaves side streets and paths dark", () => {
    // Arrange
    const line = (id: string) => nightPaint({ ...ROAD, id })["line-color"];

    // Act & Assert
    expect(line("highway_primary_inner")).toBe(line("highway_motorway_inner"));
    expect(line("highway_primary_inner")).not.toBe(line("highway_minor"));
    expect(line("highway_path")).not.toBe(line("highway_minor"));
  });

  it("tells water labels from place labels", () => {
    // Arrange
    const label = (group: string) => nightPaint({ id: "x", type: "symbol", "source-layer": group });

    // Act & Assert
    expect(label("water_name")["text-color"]).not.toBe(label("place")["text-color"]);
  });

  it("leaves layers it does not know alone", () => {
    expect(nightPaint({ id: "hills", type: "hillshade" })).toEqual({});
  });
});

describe("paintNight", () => {
  it("recolours every layer, hides road shields, and puts the glow beneath the first road", () => {
    // Arrange
    const map = fakeStyle([
      { id: "background", type: "background" },
      ROAD,
      { id: "highway-shield", type: "symbol", "source-layer": "transportation_name" },
    ]);

    // Act
    paintNight(map as unknown as MapLibreMap);

    // Assert
    expect(map.setPaintProperty).toHaveBeenCalledWith(
      "background",
      "background-color",
      expect.stringMatching(/^#/),
    );
    expect(map.setLayoutProperty).toHaveBeenCalledExactlyOnceWith(
      "highway-shield",
      "visibility",
      "none",
    );
    expect(map.addLayer).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ id: "af-road-glow", source: "tiles" }),
      ROAD.id,
    );
  });

  it("gives names room: side streets wait, city names leave, fountains stay out", () => {
    // Arrange
    const name = (id: string, group: string) => ({ id, type: "symbol", "source-layer": group });
    const isPoint = ["==", ["geometry-type"], "Point"];
    const setLayerZoomRange = vi.fn();
    const setFilter = vi.fn();
    const map = {
      ...fakeStyle([
        name("highway-name-minor", "transportation_name"),
        name("highway-name-major", "transportation_name"),
        { ...name("label_city", "place"), minzoom: 3 },
        { ...name("water_name_point_label", "water_name"), filter: isPoint },
      ]),
      setLayerZoomRange,
      setFilter,
    };

    // Act
    paintNight(map as unknown as MapLibreMap);

    // Assert
    const ranges = new Map(setLayerZoomRange.mock.calls.map(([id, from, to]) => [id, [from, to]]));
    expect([...ranges.keys()]).toEqual(["highway-name-minor", "label_city"]);
    expect(ranges.get("highway-name-minor")![0]).toBeGreaterThan(16);
    expect(ranges.get("label_city")).toEqual([3, 14]);
    expect(setFilter).toHaveBeenCalledExactlyOnceWith(
      "water_name_point_label",
      expect.arrayContaining(["all", isPoint]),
    );
  });

  it("adds no glow to a basemap without roads", () => {
    // Arrange
    const map = fakeStyle([{ id: "background", type: "background" }]);

    // Act
    paintNight(map as unknown as MapLibreMap);

    // Assert
    expect(map.addLayer).not.toHaveBeenCalled();
  });
});
