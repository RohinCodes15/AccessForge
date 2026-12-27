import type { Map as MapLibreMap } from "maplibre-gl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { metresIn, placeOf } from "./city-ground";
import type { CityAnswer, CityRequest } from "./city-worker";
import type { TileId } from "./landing-tiles";
import { contains, type Footprint } from "./building-footprints";
import { addCity, cityOf, placeFinder, type PlaceBuilding } from "./map-city";
import { BUILDINGS_LAYER, BUILDING_OPACITY } from "./map-flyover";

const fake = vi.hoisted(() => ({
  hasChip: true,
  layer: {
    add: vi.fn(),
    addLandmark: vi.fn(),
    drop: vi.fn(),
    mark: vi.fn(),
    mostSigns: 24,
    projectSigns: vi.fn((_: unknown, spots: readonly object[]) =>
      spots.map((spot, index) => ({ ...spot, at: [index * 200, 100] })),
    ),
    showSigns: vi.fn(),
    remove: vi.fn(),
  },
  create: vi.fn(),
}));
vi.mock("@/lib/webgl", () => ({ hasGraphicsChip: () => fake.hasChip }));
vi.mock("@/components/scene/map-city-layer", () => ({ createMapCityLayer: fake.create }));
vi.mock("./landing-tiles", async (original) => ({
  ...(await original<typeof import("./landing-tiles")>()),
  whenTilesKnown: (_: unknown, __: string, run: (template: string) => void) => {
    run("https://tiles.test/{z}/{x}/{y}.pbf");
    return () => {};
  },
}));

const CENTER = { lng: -121.9886, lat: 37.5485 };
let workers: FakeWorker[] = [];
/** What all of them were asked for, in order. */
let asked: TileId[] = [];
class FakeWorker {
  onmessage: ((event: { data: CityAnswer }) => void) | null = null;
  onerror: ((event: { message: string }) => void) | null = null;
  readonly terminate = vi.fn();
  constructor() {
    workers = [...workers, this];
  }
  postMessage({ id }: CityRequest) {
    asked = [...asked, id];
  }
}

function fakeMap(zoom = 16) {
  const handlers = new Map<string, () => void>();
  const view = { zoom };
  const setPaintProperty = vi.fn();
  const map = {
    getStyle: () => ({
      layers: [
        { id: "building", source: "openmaptiles", "source-layer": "building" },
        { id: BUILDINGS_LAYER },
        { id: "names" },
      ],
    }),
    getLayer: (id: string) => (id === BUILDINGS_LAYER ? {} : undefined),
    getSource: () => undefined,
    getZoom: () => view.zoom,
    getCenter: () => CENTER,
    getCanvas: () => ({ width: 2400, height: 1600 }),
    getPixelRatio: () => 2,
    unproject: () => CENTER,
    setPaintProperty,
    on: (type: string, run: () => void) => void handlers.set(type, run),
    off: (type: string) => void handlers.delete(type),
  };
  const zoomTo = (next: number) => {
    view.zoom = next;
    handlers.get("zoom")?.();
  };
  const opacity = () => setPaintProperty.mock.lastCall?.[2];
  return { map: map as unknown as MapLibreMap, zoomTo, opacity, handlers };
}
const cityIn = (id: TileId): CityAnswer => ({
  id,
  city: {
    mesh: {
      place: new Int16Array(),
      facing: new Int8Array(),
      wall: new Uint16Array(),
      index: new Uint32Array(),
    },
    trees: new Float32Array(),
    middles: [CENTER],
    heights: [30],
    standing: [],
  },
});
const LIBRARY: PlaceBuilding = {
  key: "library",
  type: "community",
  pieces: [
    {
      bbox: [CENTER.lng - 1e-4, CENTER.lat - 1e-4, CENTER.lng + 1e-4, CENTER.lat + 1e-4],
      polygon: [
        [
          [CENTER.lng - 1e-4, CENTER.lat - 1e-4],
          [CENTER.lng + 1e-4, CENTER.lat - 1e-4],
          [CENTER.lng + 1e-4, CENTER.lat + 1e-4],
          [CENTER.lng - 1e-4, CENTER.lat + 1e-4],
        ],
      ],
      height: 30,
    },
  ],
} as unknown as PlaceBuilding;

async function started(zoom?: number, landing: typeof CENTER | null = null) {
  const setup = fakeMap(zoom);
  const remove = addCity(setup.map, { landing, isStill: false });
  await vi.waitFor(() => expect(fake.create).toHaveBeenCalled());
  await Promise.resolve();
  const worker = workers.at(-1)!;
  const answerAll = () => [...asked].forEach((id) => worker.onmessage!({ data: cityIn(id) }));
  return { ...setup, remove, worker, answerAll };
}

beforeEach(() => {
  vi.clearAllMocks();
  workers = [];
  asked = [];
  fake.hasChip = true;
  fake.create.mockReturnValue(fake.layer);
  vi.stubGlobal("Worker", FakeWorker);
});
afterEach(() => vi.unstubAllGlobals());

describe("addCity", () => {
  it("leaves the plain buildings alone without a graphics chip", () => {
    fake.hasChip = false;
    const { map } = fakeMap();

    addCity(map, { landing: null, isStill: false });

    expect(cityOf(map)).toBeUndefined();
    expect(workers).toEqual([]);
  });

  it("keeps the plain buildings until every tile in view is dressed", async () => {
    // Arrange
    const { worker, opacity, answerAll } = await started();
    expect(asked.length).toBeGreaterThan(1);

    // Act and assert
    worker.onmessage!({ data: cityIn(asked[0]!) });
    expect(opacity()).toBeUndefined();
    answerAll();
    expect(opacity()).toBe(0);
  });

  it("has everything the landing shows ready before the camera is there", async () => {
    // Arrange
    const { zoomTo, opacity, answerAll } = await started(11.5, CENTER);
    answerAll();
    const count = asked.length;

    // Act
    zoomTo(15.7);

    // Assert
    expect(opacity()).toBe(0);
    expect(asked).toHaveLength(count);
  });

  it("brings the plain buildings back further out, and asks for no tile twice", async () => {
    const { zoomTo, opacity, answerAll } = await started();
    answerAll();
    const count = asked.length;

    zoomTo(12);
    expect(opacity()).toBe(BUILDING_OPACITY);
    zoomTo(16);

    expect(opacity()).toBe(0);
    expect(asked).toHaveLength(count);
  });

  it("falls back to the plain buildings when a tile fails, and stops asking after three", async () => {
    // Arrange
    const { worker, zoomTo, opacity } = await started();
    const fail = () => worker.onmessage!({ data: { id: asked[0]!, city: null } });

    // Act
    fail();
    const before = asked.length;
    zoomTo(16.1);
    expect(asked).toHaveLength(before + 1);
    fail();
    fail();
    const after = asked.length;
    zoomTo(16.2);

    // Assert
    expect(opacity()).toBe(BUILDING_OPACITY);
    expect(asked).toHaveLength(after);
  });

  it("puts a sign on a place and colours its building, until its type is hidden", async () => {
    // Arrange
    const { map, answerAll } = await started();
    answerAll();
    const markOf = () => fake.layer.mark.mock.lastCall![1](0);

    // Act and assert
    cityOf(map)!.showPlaces([LIBRARY], []);
    expect(fake.layer.showSigns.mock.lastCall![1]).toEqual([
      expect.objectContaining({ key: "library", height: 30 }),
    ]);
    expect(markOf()).toEqual(expect.objectContaining({ isLit: false, isTop: true }));

    cityOf(map)!.light("library");
    expect(markOf()).toEqual(expect.objectContaining({ isLit: true }));

    cityOf(map)!.hideTypes(["community"]);
    expect(markOf()).toBeNull();
    expect(fake.layer.showSigns.mock.lastCall![1]).toEqual([]);
  });

  it("gives a stop on the street a sign only where the buildings' signs leave room", async () => {
    // Arrange: the fake screen puts the first of each kind on the same spot.
    const { map, answerAll } = await started();
    answerAll();
    const stop = { key: "stop", type: "transit", ...CENTER } as const;
    const shownKeys = () =>
      fake.layer.showSigns.mock.lastCall![1].map(({ key }: { key: string }) => key);

    // Act and assert
    cityOf(map)!.showPlaces([LIBRARY], [stop]);
    expect(shownKeys()).toEqual(["library"]);
    cityOf(map)!.showPlaces([], [stop]);
    expect(shownKeys()).toEqual(["stop"]);
  });

  it("measures signs from the corner of a loaded tile", async () => {
    const { map, answerAll } = await started();
    answerAll();

    cityOf(map)!.showPlaces([LIBRARY], []);

    const [sign] = fake.layer.showSigns.mock.lastCall![1];
    const { x, z } = metresIn(placeOf(asked[0]!), CENTER);
    expect(sign.x).toBeCloseTo(x, 0);
    expect(sign.z).toBeCloseTo(z, 0);
  });

  it("asks for no tile before the layer is ready to draw it", async () => {
    // Arrange
    let finish: (made: unknown) => void = () => {};
    fake.create.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    addCity(fakeMap().map, { landing: null, isStill: false });
    await vi.waitFor(() => expect(fake.create).toHaveBeenCalled());
    expect(asked).toEqual([]);

    // Act
    finish(fake.layer);

    // Assert
    await vi.waitFor(() => expect(asked.length).toBeGreaterThan(1));
  });

  it("takes the layer away again when the map was left while it got ready", async () => {
    // Arrange
    let finish: (made: unknown) => void = () => {};
    fake.create.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    const remove = addCity(fakeMap().map, { landing: null, isStill: false });
    await vi.waitFor(() => expect(fake.create).toHaveBeenCalled());

    // Act
    remove();
    finish(fake.layer);

    // Assert
    await vi.waitFor(() => expect(fake.layer.remove).toHaveBeenCalledOnce());
    expect(asked).toEqual([]);
  });

  it("stops its worker and forgets the map when removed", async () => {
    const { map, remove, handlers } = await started();

    remove();

    expect(workers.length).toBeGreaterThan(1);
    workers.forEach(({ terminate }) => expect(terminate).toHaveBeenCalledOnce());
    expect(fake.layer.remove).toHaveBeenCalledOnce();
    expect(cityOf(map)).toBeUndefined();
    expect(handlers.size).toBe(0);
  });
});

describe("placeFinder", () => {
  /** Always the same "random" numbers, so that a failure can be repeated. */
  function numbers(seed: number) {
    let state = seed;
    return () => (state = (state * 16807) % 2147483647) / 2147483647;
  }

  it("finds the same place as looking through every piece, the first one where they overlap", () => {
    // Arrange: pieces from a few metres wide to several cells of the grid.
    const next = numbers(7);
    const piece = (): Footprint => {
      const [west, south] = [CENTER.lng + next() * 0.01, CENTER.lat + next() * 0.01];
      const [east, north] = [west + 1e-4 + next() * 0.003, south + 1e-4 + next() * 0.003];
      const ring = [
        [west, south],
        [east, south],
        [west, north],
        [west, south],
      ];
      return { bbox: [west, south, east, north], polygon: [ring] } as unknown as Footprint;
    };
    const places = Array.from({ length: 60 }, (_, index): PlaceBuilding => ({
      key: `place ${index}`,
      type: "community",
      pieces: [piece(), piece()],
    }));
    const spots = Array.from({ length: 2000 }, () => ({
      lng: CENTER.lng + next() * 0.013,
      lat: CENTER.lat + next() * 0.013,
    }));
    const slowly = ({ lng, lat }: typeof CENTER) =>
      places.find(({ pieces }) =>
        pieces.some(({ polygon }) => contains(polygon[0] ?? [], [lng, lat])),
      )?.key;

    // Act
    const placeAt = placeFinder(places);
    const found = spots.map((spot) => placeAt(spot)?.key);

    // Assert
    expect(found).toEqual(spots.map(slowly));
    expect(found.filter(Boolean).length).toBeGreaterThan(500);
  });
});
