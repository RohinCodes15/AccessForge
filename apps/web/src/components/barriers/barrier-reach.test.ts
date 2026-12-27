import type { Map as MapLibreMap } from "maplibre-gl";
import { afterEach, describe, expect, it, vi } from "vitest";
import { showBarrierReach } from "./map-interactions";

const BARRIER = { lng: 0, lat: 0 };
const path = (lng: number) => ({
  toJSON: () => ({
    geometry: {
      type: "LineString",
      coordinates: [
        [lng, 0],
        [lng, 0.001],
      ],
    },
  }),
});

function fakeMap() {
  const setData = new Map<string, ReturnType<typeof vi.fn>>();
  const map = {
    getStyle: () => ({
      layers: [{ id: "b", source: "tiles", "source-layer": "building" }],
    }),
    getSource: (id: string) => {
      if (!setData.has(id)) setData.set(id, vi.fn());
      return { setData: setData.get(id) };
    },
    getLayer: () => ({}),
    querySourceFeatures: () => [path(0.0001), path(0.01)],
    once: vi.fn(),
    off: vi.fn(),
  };
  const countsShown = () =>
    [...setData.values()].map((send) => send.mock.lastCall![0].features?.length ?? 1);
  return { map: map as unknown as MapLibreMap, fake: map, setData, countsShown };
}

describe("showBarrierReach", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("lights only the footpaths near the barrier, without a pulse when motion is reduced", () => {
    // Arrange
    const requestFrame = vi.fn();
    vi.stubGlobal("requestAnimationFrame", requestFrame);
    const { map, fake, countsShown } = fakeMap();

    // Act
    const stop = showBarrierReach(map, BARRIER, true);

    // Assert: the area, the ring, and one of the two paths.
    expect(countsShown()).toEqual([1, 1, 1]);
    expect(requestFrame).not.toHaveBeenCalled();
    stop();
    expect(fake.off).toHaveBeenCalledWith("idle", expect.any(Function));
  });

  it("clears the highlight when nothing is selected", () => {
    const { map, countsShown } = fakeMap();
    showBarrierReach(map, null, false);
    expect(countsShown()).toEqual([0, 0, 0]);
  });

  it("ends its pulse at the edge and asks for no more frames", () => {
    // Arrange
    const frames: ((now: number) => void)[] = [];
    vi.stubGlobal("requestAnimationFrame", (run: (now: number) => void) => frames.push(run));
    vi.stubGlobal("cancelAnimationFrame", vi.fn());
    const { map } = fakeMap();
    showBarrierReach(map, BARRIER, false);

    // Act
    frames.shift()!(performance.now());
    expect(frames).toHaveLength(1);
    frames.shift()!(performance.now() + 60_000);

    // Assert
    expect(frames).toEqual([]);
  });
});
