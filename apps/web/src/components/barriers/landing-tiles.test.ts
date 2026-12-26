import type { Map as MapLibreMap } from "maplibre-gl";
import { PbfWriter } from "pbf";
import { afterEach, describe, expect, it, vi } from "vitest";
import { landingTileIds, loadLandingTiles, type LandingTile } from "./landing-tiles";
import { refreshDestinations, refreshInSteps } from "./map-destinations";

const CENTER = { lng: -77.04, lat: 38.91 };
const TILES_URL = "https://tiles.test/{z}/{x}/{y}.pbf";
const TILE_EXTENT = 4096;

/**
 * One vector tile holding a hospital, in the Mapbox Vector Tile encoding. It stands in the middle
 * unless told otherwise; `position` is doubled, as the encoding doubles it.
 */
function hospitalTile(position = TILE_EXTENT): Uint8Array<ArrayBuffer> {
  const tags = { class: "hospital", name: "General" };
  const pbf = new PbfWriter();
  pbf.writeMessage(
    3,
    (_, layer) => {
      layer.writeVarintField(15, 2);
      layer.writeStringField(1, "poi");
      layer.writeMessage(
        2,
        (__, feature) => {
          feature.writePackedVarint(2, [0, 0, 1, 1]);
          feature.writeVarintField(3, 1);
          // MoveTo once, then the zigzag-encoded position.
          feature.writePackedVarint(4, [9, position, TILE_EXTENT]);
        },
        null,
      );
      Object.keys(tags).forEach((key) => layer.writeStringField(3, key));
      Object.values(tags).forEach((value) =>
        layer.writeMessage(4, (text, field) => field.writeStringField(1, text), value),
      );
      layer.writeVarintField(5, TILE_EXTENT);
    },
    null,
  );
  return new Uint8Array(pbf.finish());
}

/** Covers every landing tile, as a view from far out does. */
const WHOLE_WORLD = { z: 0, x: 0, y: 0 };

/** A map stopped far out: its own tiles hold no places. */
function farMap(tiles: string[] | undefined, onScreen = [WHOLE_WORLD], live: object[] = []) {
  const handlers = new Set<() => void>();
  const source = { tiles, setData: vi.fn() };
  const map = {
    getStyle: () => ({
      layers: [{ id: "building", source: "base", "source-layer": "building" }],
    }),
    getSource: () => source,
    querySourceFeatures: () => live,
    coveringTiles: () => onScreen.map((canonical) => ({ canonical })),
    on: (_: string, handler: () => void) => handlers.add(handler),
    off: (_: string, handler: () => void) => handlers.delete(handler),
  };
  return { map: map as unknown as MapLibreMap, source, handlers };
}

afterEach(() => vi.restoreAllMocks());

describe("landing tiles", () => {
  it("picks four neighbouring tiles around the landing point", () => {
    expect(landingTileIds(CENTER)).toEqual([
      { x: 4685, y: 6266 },
      { x: 4685, y: 6267 },
      { x: 4686, y: 6266 },
      { x: 4686, y: 6267 },
    ]);
  });

  it("counts places at the landing while the camera is too far out to load any", async () => {
    // Arrange
    vi.spyOn(globalThis, "fetch").mockImplementation(async () => new Response(hospitalTile()));
    const { map } = farMap([TILES_URL]);
    expect(refreshDestinations(map).health).toBe(0);

    // Act
    const tiles = await new Promise<readonly LandingTile[]>((resolve) => {
      loadLandingTiles(map, CENTER, resolve);
    });

    // Assert
    expect(fetch).toHaveBeenCalledWith("https://tiles.test/14/4685/6266.pbf", expect.anything());
    expect(refreshDestinations(map, tiles).health).toBe(4);
  });

  it("counts the same in small steps, and sends the places once for the same tiles", async () => {
    // Arrange
    vi.spyOn(globalThis, "fetch").mockImplementation(async () => new Response(hospitalTile()));
    const { map, source } = farMap([TILES_URL]);
    const tiles = await new Promise<readonly LandingTile[]>((resolve) => {
      loadLandingTiles(map, CENTER, resolve);
    });

    // Act
    const inSteps = () =>
      new Promise<number>((resolve) => {
        refreshInSteps(map, tiles, ({ health }) => resolve(health));
      });

    // Assert
    expect(await inSteps()).toBe(4);
    expect(await inSteps()).toBe(4);
    expect(source.setData).toHaveBeenCalledTimes(1);
  });

  it("stops when it is called off", async () => {
    const { map } = farMap([TILES_URL]);
    const counted = vi.fn();
    vi.useFakeTimers();

    refreshInSteps(map, [], counted)();
    vi.advanceTimersByTime(5000);

    expect(counted).not.toHaveBeenCalled();
    vi.useRealTimers();
  });

  it.each([
    { view: "one tile", onScreen: [{ z: 14, x: 4685, y: 6266 }], expected: 1 },
    {
      view: "the coarser tile above two of them",
      onScreen: [{ z: 13, x: 2342, y: 3133 }],
      expected: 2,
    },
    { view: "a quarter of one tile", onScreen: [{ z: 15, x: 9371, y: 12532 }], expected: 1 },
    { view: "somewhere else", onScreen: [{ z: 14, x: 4700, y: 6266 }], expected: 0 },
  ])("counts only the tiles on screen: $view", async ({ onScreen, expected }) => {
    // Arrange
    vi.spyOn(globalThis, "fetch").mockImplementation(async () => new Response(hospitalTile()));
    const { map } = farMap([TILES_URL], onScreen);

    // Act
    const tiles = await new Promise<readonly LandingTile[]>((resolve) => {
      loadLandingTiles(map, CENTER, resolve);
    });

    // Assert
    expect(refreshDestinations(map, tiles).health).toBe(expected);
  });

  it("leaves a tile to the map once the map has loaded any of it, even as a finer slice", async () => {
    // Arrange: past zoom 14 the map cuts each tile into quarters and drops those off screen.
    vi.spyOn(globalThis, "fetch").mockImplementation(async () => new Response(hospitalTile()));
    const quarter = { z: 15, x: 2 * 4685 + 1, y: 2 * 6266 };
    const building = {
      _z: quarter.z,
      _x: quarter.x,
      _y: quarter.y,
      properties: {},
      toJSON: () => ({ geometry: { type: "Polygon", coordinates: [] } }),
    };
    const { map } = farMap([TILES_URL], [quarter], [building]);

    // Act
    const tiles = await new Promise<readonly LandingTile[]>((resolve) => {
      loadLandingTiles(map, CENTER, resolve);
    });

    // Assert
    expect(refreshDestinations(map, tiles).health).toBe(0);
  });

  it("leaves out a place in a tile's border, which belongs to the tile next to it", async () => {
    // Arrange
    const pastTheEdge = 2 * (TILE_EXTENT + 10);
    vi.spyOn(globalThis, "fetch").mockImplementation(
      async () => new Response(hospitalTile(pastTheEdge)),
    );
    const { map } = farMap([TILES_URL], [{ z: 14, x: 4686, y: 6266 }]);

    // Act
    const tiles = await new Promise<readonly LandingTile[]>((resolve) => {
      loadLandingTiles(map, CENTER, resolve);
    });

    // Assert
    expect(refreshDestinations(map, tiles).health).toBe(0);
  });

  it("waits for the basemap to name its tiles, then asks once", async () => {
    // Arrange
    vi.spyOn(globalThis, "fetch").mockImplementation(async () => new Response(hospitalTile()));
    const { map, source, handlers } = farMap(undefined);
    const onLoad = vi.fn();
    loadLandingTiles(map, CENTER, onLoad);
    expect(handlers.size).toBe(1);

    // Act
    source.tiles = [TILES_URL];
    handlers.forEach((handler) => handler());

    // Assert
    await vi.waitFor(() => expect(onLoad).toHaveBeenCalledOnce());
    expect(handlers.size).toBe(0);
  });

  it("logs a failed request, and stays silent after cleanup", async () => {
    // Arrange
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(globalThis, "fetch").mockImplementation(async () => new Response("", { status: 503 }));
    const onLoad = vi.fn();

    // Act
    loadLandingTiles(farMap([TILES_URL]).map, CENTER, onLoad)();
    loadLandingTiles(farMap([TILES_URL]).map, CENTER, onLoad);

    // Assert
    await vi.waitFor(() => expect(logged).toHaveBeenCalledOnce());
    expect(onLoad).not.toHaveBeenCalled();
  });
});
