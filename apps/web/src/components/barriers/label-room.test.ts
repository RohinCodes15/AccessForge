import type { Map as MapLibreMap } from "maplibre-gl";
import { describe, expect, it, vi } from "vitest";
import {
  addLabelRoom,
  keepClear,
  markerRooms,
  whenMarkersSettle,
  withoutOverlap,
} from "./label-room";

function fakeMap() {
  const setData = vi.fn();
  const map = {
    addImage: vi.fn(),
    addSource: vi.fn(),
    addLayer: vi.fn(),
    getSource: () => ({ setData }),
    unproject: ([x, y]: [number, number]) => ({ lng: x, lat: y }),
  };
  return { map: map as unknown as MapLibreMap, setData, addLayer: map.addLayer };
}
const sizesIn = (setData: ReturnType<typeof vi.fn>) =>
  setData.mock.lastCall![0].features.map(
    ({ properties }: { properties: { size: number } }) => properties.size,
  );

describe("label room", () => {
  it("adds its layer above all others, so names give way to it", () => {
    const { map, addLayer } = fakeMap();
    addLabelRoom(map);
    expect(addLayer.mock.calls[0]).toHaveLength(1);
  });

  it("keeps the room of markers and of signs apart", () => {
    // Arrange
    const { map, setData } = fakeMap();
    keepClear(map, "markers", [{ x: 1, y: 1, size: 52 }]);

    // Act
    keepClear(map, "signs", [{ x: 9, y: 9, size: 46 }]);
    keepClear(map, "markers", [{ x: 2, y: 2, size: 72 }]);

    // Assert
    expect(sizesIn(setData).toSorted()).toEqual([46, 72]);
    expect(markerRooms(map)).toEqual([{ x: 2, y: 2, size: 72 }]);
  });

  it("tells the signs when the markers have settled, and not about themselves", () => {
    const { map } = fakeMap();
    const run = vi.fn();
    whenMarkersSettle(map, run);

    keepClear(map, "signs", []);
    expect(run).not.toHaveBeenCalled();
    keepClear(map, "markers", []);
    expect(run).toHaveBeenCalledOnce();
  });

  it("drops the later one of two squares that touch, and any on a taken spot", () => {
    const at = (x: number) => ({ x, y: 0, size: 40 });
    expect(withoutOverlap([at(0), at(30), at(80), at(200)], [at(210)])).toEqual([at(0), at(80)]);
  });
});
