import { act, renderHook } from "@testing-library/react";
import type { Map as MapLibreMap, Marker as MapLibreMarker } from "maplibre-gl";
import { afterEach, describe, expect, it, vi } from "vitest";
import { markerRooms } from "@/components/barriers/label-room";
import { FakeMap, Marker } from "@/test/fake-maplibre";
import { useMarkers, type Pin } from "./use-markers";

const WIDTH = 14;
const pin = (key: string, lng: number, anchor?: Pin["anchor"]): Pin => ({
  key,
  at: { lng, lat: 0 },
  anchor,
  create: () => document.createElement("div"),
});

function shown(pins: readonly Pin[]) {
  vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockReturnValue(WIDTH);
  vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(WIDTH);
  const setOffset = vi.spyOn(Marker.prototype, "setOffset");
  const map = new FakeMap({ container: document.createElement("div") });
  const loaded = {
    map: map as unknown as MapLibreMap,
    MarkerClass: Marker as unknown as typeof MapLibreMarker,
  };
  const { unmount } = renderHook(() => useMarkers(loaded, pins));
  return { map, loaded, setOffset, unmount };
}

describe("useMarkers", () => {
  afterEach(() => vi.restoreAllMocks());

  it("moves pins on the same spot apart, but not one that points at its spot", () => {
    // Arrange and act: the fake map puts 1e-5 degrees on one pixel.
    const { loaded, setOffset } = shown([pin("a", 0), pin("b", 0.00002), pin("lamp", 0, "bottom")]);

    // Assert: names stay clear of where the pins are drawn, not of where they came from.
    const [a, b, lamp] = markerRooms(loaded.map);
    expect(setOffset).toHaveBeenCalledTimes(2);
    expect(b!.x - a!.x).toBeGreaterThanOrEqual(WIDTH);
    expect(lamp!.x).toBe(0);
  });

  it("keeps the map's names clear of its pins, again after every move", () => {
    const { map, loaded, unmount } = shown([pin("lamp", 0, "bottom")]);
    expect(markerRooms(loaded.map)).toEqual([{ x: 0, y: -WIDTH / 2, size: WIDTH }]);

    map.project.mockReturnValue({ x: 50, y: 50 });
    act(() => map.emit("moveend"));

    expect(markerRooms(loaded.map)).toEqual([{ x: 50, y: 50 - WIDTH / 2, size: WIDTH }]);
    unmount();
  });
});
