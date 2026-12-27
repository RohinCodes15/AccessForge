import type { Map as MapLibreMap, Marker } from "maplibre-gl";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Barrier } from "@/lib/barriers";
import {
  MODEL_ZOOM,
  MOST_MODELS,
  RISE_ZOOM,
  createMapModels,
  modelWidthM,
  standing,
} from "./map-models";

const layer = { stand: vi.fn(), remove: vi.fn() };
const createMapModelLayer = vi.fn(() => layer);
vi.mock("@/components/scene/street-map-layer", () => ({
  createMapModelLayer: () => createMapModelLayer(),
}));
const hasGraphicsChip = vi.fn(() => true);
const camera = { rest: (run: () => void) => run() };
vi.mock("@/lib/webgl", () => ({
  hasGraphicsChip: () => hasGraphicsChip(),
  whenStill: (run: () => void) => {
    let isOff = false;
    camera.rest(() => isOff || run());
    return () => (isOff = true);
  },
}));

const barrier = (id: string, state: Barrier["state"] = "unverified") =>
  ({ id, state, type: "obstruction", location: { lng: -122, lat: 37 } }) as unknown as Barrier;

function setUp(barriers: readonly Barrier[], zoom: number) {
  const view = { zoom };
  const handlers = new Set<() => void>();
  const map = {
    getZoom: () => view.zoom,
    on: (_: string, handler: () => void) => handlers.add(handler),
    off: (_: string, handler: () => void) => handlers.delete(handler),
  } as unknown as MapLibreMap;
  const elements = new Map(barriers.map(({ id }) => [id, document.createElement("button")]));
  const markers = new Map(
    [...elements].map(([id, element]) => [id, { getElement: () => element } as unknown as Marker]),
  );
  const models = createMapModels(map, barriers, markers);
  const zoomTo = (next: number) => {
    view.zoom = next;
    handlers.forEach((handler) => handler());
  };
  const modeled = () =>
    [...elements].filter(([, element]) => element.hasAttribute("data-model")).map(([id]) => id);
  return { models, zoomTo, modeled, handlers };
}

afterEach(() => {
  vi.clearAllMocks();
  hasGraphicsChip.mockReturnValue(true);
});

describe("the size of a model", () => {
  it("rises out of the ground, then stays about as wide on the screen", () => {
    expect(modelWidthM(RISE_ZOOM, 40)).toBe(0);
    expect(modelWidthM(MODEL_ZOOM, 40)).toBeGreaterThan(0);
    expect(modelWidthM(MODEL_ZOOM + 2, 40)).toBeLessThan(modelWidthM(MODEL_ZOOM, 40));
  });
});

describe("standing", () => {
  it("leaves out barriers in a group, and records that say nothing about the street", () => {
    const barriers = [barrier("a"), barrier("b"), barrier("c", "rejected")];

    expect([...standing(barriers, ["a", "c"]).keys()]).toEqual(["a"]);
  });

  it("shows the finished repair once it is stored", () => {
    expect(standing([barrier("a", "resolved")], ["a"]).get("a")!.look).toBe("fixed_walk");
  });

  it("stops at the most that fit", () => {
    const many = Array.from({ length: MOST_MODELS + 9 }, (_, index) => barrier(String(index)));

    expect(
      standing(
        many,
        many.map(({ id }) => id),
      ).size,
    ).toBe(MOST_MODELS);
  });
});

describe("createMapModels", () => {
  it("fetches the models only when the map is close, and marks their markers", async () => {
    const { models, zoomTo, modeled } = setUp([barrier("a"), barrier("b")], 14);
    models.show(["a"]);
    expect(createMapModelLayer).not.toHaveBeenCalled();

    zoomTo(17);
    await vi.waitFor(() => expect(modeled()).toEqual(["a"]));
    expect(layer.stand).toHaveBeenLastCalledWith([
      expect.objectContaining({ look: "obstruction" }),
    ]);

    zoomTo(15);
    expect(modeled()).toEqual([]);
  });

  it("makes the models ready only once the map rests, and not at all after it was left", () => {
    // Arrange
    let rest = () => {};
    camera.rest = (run) => (rest = run);
    const first = setUp([barrier("a")], 14);
    const second = setUp([barrier("a")], 14);

    // Act and assert
    first.zoomTo(17);
    expect(createMapModelLayer).not.toHaveBeenCalled();
    rest();
    second.zoomTo(17);
    second.models.dispose();
    rest();
    camera.rest = (run) => run();

    return vi.waitFor(() => expect(createMapModelLayer).toHaveBeenCalledOnce());
  });

  it("keeps the flat pictures without a graphics chip", () => {
    hasGraphicsChip.mockReturnValue(false);
    const { models, modeled } = setUp([barrier("a")], 17);

    models.show(["a"]);

    expect(createMapModelLayer).not.toHaveBeenCalled();
    expect(modeled()).toEqual([]);
  });

  it("keeps the flat pictures when the models cannot be drawn", async () => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    createMapModelLayer.mockImplementationOnce(() => {
      throw new Error("no layer");
    });
    const { models, modeled } = setUp([barrier("a")], 17);

    models.show(["a"]);

    await vi.waitFor(() => expect(logged).toHaveBeenCalled());
    expect(modeled()).toEqual([]);
    logged.mockRestore();
  });

  it("touches the markers only when something changes", async () => {
    const { models, zoomTo, modeled } = setUp([barrier("a"), barrier("b")], 17);
    models.show(["a"]);
    await vi.waitFor(() => expect(modeled()).toEqual(["a"]));
    const touched = vi.spyOn(Element.prototype, "setAttribute");

    zoomTo(17.2);
    zoomTo(17.4);
    expect(touched).not.toHaveBeenCalled();

    models.show(["b"]);
    expect(modeled()).toEqual(["b"]);
    touched.mockRestore();
  });

  it("takes everything away with the map", async () => {
    const { models, modeled, handlers } = setUp([barrier("a")], 17);
    models.show(["a"]);
    await vi.waitFor(() => expect(modeled()).toEqual(["a"]));

    models.dispose();

    expect(modeled()).toEqual([]);
    expect(layer.remove).toHaveBeenCalled();
    expect(handlers.size).toBe(0);
  });
});
