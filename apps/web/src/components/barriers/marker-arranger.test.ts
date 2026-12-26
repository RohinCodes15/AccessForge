import type { Map as MapLibreMap, Marker as MapLibreMarker } from "maplibre-gl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Barrier } from "@/lib/barriers";
import { SAMPLE_BARRIERS } from "@/lib/sample-barriers";
import {
  FakeMap,
  Marker,
  fakeBounds,
  fakeMapControl,
  resetFakeMaplibre,
} from "@/test/fake-maplibre";
import { createMarkerElement } from "./barrier-marker";
import { createMarkerArranger } from "./marker-arranger";

/** Three barriers on one street, 20 screen pixels apart at the far zoom and 200 at the near one. */
const FAR = 13;
const NEAR = 15;
const BARRIERS: readonly Barrier[] = SAMPLE_BARRIERS.slice(0, 3).map((barrier, index) => ({
  ...barrier,
  id: `b${index}`,
  location: { lng: index, lat: 0 },
}));

function setUp(isAnimated = true) {
  const container = document.createElement("div");
  document.body.append(container);
  const map = new FakeMap({ container, zoom: FAR });
  map.project.mockImplementation(([lng]) => ({
    x: lng * (map.getZoom() >= NEAR ? 200 : 20),
    y: 0,
  }));
  const markers = new Map(
    BARRIERS.map((barrier, index) => {
      const element = createMarkerElement(barrier, index);
      const marker = new Marker({ element }).setLngLat([barrier.location.lng, 0]);
      return [barrier.id, marker as unknown as MapLibreMarker];
    }),
  );
  const arranger = createMarkerArranger({
    map: map as unknown as MapLibreMap,
    MarkerClass: Marker as unknown as typeof MapLibreMarker,
    markers,
    locations: new Map(BARRIERS.map(({ id, location }) => [id, location])),
    selectedId: null,
    isAnimated,
  });
  const clusters = () => [
    ...container.querySelectorAll<HTMLElement>("[aria-label*='close together']"),
  ];
  const shown = () => BARRIERS.filter(({ id }) => markers.get(id)!.getElement().isConnected);
  const pin = (id: string) => markers.get(id)!.getElement().firstElementChild as HTMLElement;
  return { map, arranger, clusters, shown, pin };
}

let clock = 0;
beforeEach(() => {
  resetFakeMaplibre();
  clock = 0;
  vi.spyOn(performance, "now").mockImplementation(() => (clock += 1000));
});
afterEach(() => {
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

describe("createMarkerArranger", () => {
  it("shows one numbered cluster for markers that would cover each other", () => {
    const { arranger, clusters, shown } = setUp();

    arranger.settle();

    expect(clusters().map((cluster) => cluster.textContent)).toEqual(["3"]);
    expect(shown()).toEqual([]);
  });

  it("splits the cluster while the zoom runs, each pin starting from where it stood", () => {
    const { arranger, clusters, shown, pin } = setUp();
    arranger.settle();

    fakeMapControl.zoom = NEAR;
    arranger.regroup();

    expect(clusters()).toEqual([]);
    expect(shown()).toHaveLength(3);
    // The cluster stood over the middle barrier: the outer two slide out from it.
    expect(["b0", "b1", "b2"].map((id) => pin(id).style.getPropertyValue("--split-x"))).toEqual([
      "200px",
      "0px",
      "-200px",
    ]);
    expect(pin("b0")).toHaveClass("af-split");
  });

  it("joins the markers again on the way out", () => {
    const { arranger, clusters } = setUp();
    fakeMapControl.zoom = NEAR;
    arranger.settle();

    fakeMapControl.zoom = FAR;
    arranger.regroup();

    expect(clusters()).toHaveLength(1);
    expect(clusters()[0]!.firstElementChild).toHaveClass("af-spring-in");
  });

  it("leaves a cluster alone while nothing about it changes", () => {
    const { arranger, clusters } = setUp();
    arranger.settle();
    const [before] = clusters();

    arranger.regroup();
    arranger.settle();

    expect(clusters()).toEqual([before]);
  });

  it("changes at once, with no motion, when motion is reduced", () => {
    const { arranger, shown, pin } = setUp(false);
    arranger.settle();

    fakeMapControl.zoom = NEAR;
    arranger.regroup();

    expect(shown()).toHaveLength(3);
    expect(pin("b0")).not.toHaveClass("af-split");
  });

  it("keeps markers off the map while they are far outside the view", () => {
    const { map, arranger, shown } = setUp();
    fakeMapControl.zoom = NEAR;
    map.getBounds.mockReturnValue(fakeBounds(-0.5, -1, 0.5, 1));
    arranger.settle();
    expect(shown().map(({ id }) => id)).toEqual(["b0"]);

    map.getBounds.mockReturnValue(fakeBounds(1.5, -1, 2.5, 1));
    arranger.settle();

    expect(shown().map(({ id }) => id)).toEqual(["b2"]);
  });

  it("moves only the marker that came back, not every one after it", () => {
    const { map, arranger, shown, pin } = setUp();
    fakeMapControl.zoom = NEAR;
    map.getBounds.mockReturnValue(fakeBounds(0.9, -1, 2.1, 1));
    arranger.settle();
    expect(shown()).toHaveLength(2);
    const moved = [
      vi.spyOn(Element.prototype, "before"),
      vi.spyOn(Element.prototype, "after"),
    ] as const;

    map.getBounds.mockReturnValue(fakeBounds());
    arranger.settle();

    expect(moved.flatMap(({ mock }) => mock.calls)).toHaveLength(1);
    const inOrder = [...pin("b0").parentElement!.parentElement!.children];
    expect(["b0", "b1", "b2"].map((id) => inOrder.indexOf(pin(id).parentElement!))).toEqual(
      ["b0", "b1", "b2"].map((_, index) => inOrder.indexOf(pin("b0").parentElement!) + index),
    );
  });

  it("removes its clusters when the map is done with it", () => {
    const { arranger, clusters } = setUp();
    arranger.settle();

    arranger.dispose();

    expect(clusters()).toEqual([]);
  });
});
