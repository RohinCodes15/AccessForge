import type { Map as MapLibreMap } from "maplibre-gl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  addDestinationLayers,
  refreshDestinations,
  setHiddenPlaceTypes,
  trackDestinationHover,
  type DestinationHover,
} from "./map-destinations";
import { BUILDINGS_LAYER } from "./map-flyover";
import { PLACE_BUILDINGS_LAYER } from "./place-types";

const STYLE = [
  { id: "building", type: "fill", source: "tiles", "source-layer": "building" },
  { id: "street_names", type: "symbol", source: "tiles" },
  { id: BUILDINGS_LAYER, type: "fill-extrusion", source: "tiles" },
  { id: "place_names", type: "symbol", source: "tiles" },
];
type Handler = (event: object) => void;

function fakeMap({ hasBuildings = true, features = {} as Record<string, object[]> } = {}) {
  const handlers = new Map<string, Handler>();
  const added = new Map<string, string | undefined>();
  const setData = vi.fn();
  const container = document.createElement("div");
  Object.defineProperty(container, "clientWidth", { value: 1000 });
  const map = {
    style: {},
    getStyle: () => ({ layers: hasBuildings ? STYLE : [] }),
    getLayer: (id: string) =>
      added.has(id) || (hasBuildings && id === BUILDINGS_LAYER) || undefined,
    addLayer: vi.fn(({ id }: { id: string }, before?: string) => void added.set(id, before)),
    addSource: vi.fn(),
    getSource: () => ({ setData }),
    setFilter: vi.fn(),
    setFeatureState: vi.fn(),
    querySourceFeatures: (_: string, { sourceLayer }: { sourceLayer: string }) =>
      features[sourceLayer] ?? [],
    queryRenderedFeatures: vi.fn((): object[] => []),
    coveringTiles: () => [],
    getContainer: () => container,
    getCanvas: () => container,
    on: (type: string, run: Handler) => void handlers.set(type, run),
    off: (type: string) => void handlers.delete(type),
  };
  return { map: map as unknown as MapLibreMap, fake: map, added, handlers, setData };
}
const square = (lng: number, lat: number, wide: number) => [
  [lng, lat],
  [lng + wide, lat],
  [lng + wide, lat + wide],
  [lng, lat + wide],
  [lng, lat],
];
const feature = (geometry: object, properties: object) => ({
  _z: 14,
  _x: 1,
  _y: 1,
  properties,
  toJSON: () => ({ geometry }),
});

describe("the place layers", () => {
  it("tints the buildings after they are drawn, and lays stops beneath the street names", () => {
    const { map, added } = fakeMap();

    addDestinationLayers(map);

    // Drawn first, the tint would let the streets show through the building.
    expect(added.get(PLACE_BUILDINGS_LAYER)).toBe("place_names");
    expect(added.get("af-place-dots")).toBe("street_names");
  });

  it("adds nothing to a basemap without buildings", () => {
    const { map, fake } = fakeMap({ hasBuildings: false });
    addDestinationLayers(map);
    setHiddenPlaceTypes(map, ["health"]);
    expect(fake.addLayer).not.toHaveBeenCalled();
    expect(fake.setFilter).not.toHaveBeenCalled();
  });

  it("counts a place, and colours the whole building that holds it", () => {
    // Arrange
    const { map, setData } = fakeMap({
      features: {
        building: [
          feature(
            { type: "Polygon", coordinates: [square(0, 0, 0.001)] },
            { render_height: 20, render_min_height: 0 },
          ),
        ],
        poi: [
          feature(
            { type: "Point", coordinates: [0.0005, 0.0005] },
            { class: "hospital", name: "City Hospital" },
          ),
          feature({ type: "Point", coordinates: [0.01, 0.01] }, { class: "bus", name: "Main St" }),
          feature({ type: "Point", coordinates: [0.02, 0.02] }, { class: "bar" }),
        ],
      },
    });
    addDestinationLayers(map);

    // Act
    const counts = refreshDestinations(map);

    // Assert
    expect(counts).toEqual(expect.objectContaining({ health: 1, transit: 1, food: 0 }));
    const kinds = setData.mock.lastCall![0].features.map(
      ({ properties }: { properties: { kind: string } }) => properties.kind,
    );
    expect(kinds.toSorted()).toEqual(["building", "ring", "stop"]);
    // The same tiles again change nothing, or the map would never come to rest.
    refreshDestinations(map);
    expect(setData).toHaveBeenCalledOnce();
  });
});

describe("pointing at a place", () => {
  beforeEach(() => {
    vi.stubGlobal("requestAnimationFrame", (run: (now: number) => void) => {
      run(0);
      return 0;
    });
    vi.stubGlobal("cancelAnimationFrame", () => {});
  });
  afterEach(() => vi.unstubAllGlobals());

  const hovering = (properties: object | null, x = 100) => {
    const setup = fakeMap();
    addDestinationLayers(setup.map);
    setup.fake.queryRenderedFeatures.mockReturnValue(
      properties ? [{ id: "clinic", properties }] : [],
    );
    const onChange = vi.fn<(hover: DestinationHover | null) => void>();
    const stop = trackDestinationHover(setup.map, onChange);
    const move = () =>
      setup.handlers.get("mousemove")!({ point: { x, y: 300 }, lngLat: { lng: 1, lat: 2 } });
    return { ...setup, onChange, stop, move };
  };

  it("names it and says what else is in the building", () => {
    const { move, onChange } = hovering({ name: "Clinic", label: "Healthcare", otherCount: 2 });

    move();

    expect(onChange).toHaveBeenLastCalledWith(
      expect.objectContaining({
        name: "Clinic",
        typeLabel: "Healthcare",
        otherCount: 2,
        isNearRight: false,
        isNearTop: false,
      }),
    );
  });

  it("falls back to its type without a name, and flips the tag at the right edge", () => {
    const { move, onChange } = hovering({ label: "Healthcare" }, 950);

    move();

    expect(onChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ name: "Healthcare", otherCount: 0, isNearRight: true }),
    );
  });

  it("takes the tag away when the pointer leaves, and stops listening when told", () => {
    const { move, onChange, handlers, stop } = hovering({ name: "Clinic" });
    move();

    handlers.get("mouseout")!({});
    expect(onChange).toHaveBeenLastCalledWith(null);

    stop();
    expect(handlers.size).toBe(0);
  });

  it("shows no tag where there is no place", () => {
    const { move, onChange } = hovering(null);
    move();
    expect(onChange).not.toHaveBeenCalledWith(expect.objectContaining({ name: expect.anything() }));
  });
});
