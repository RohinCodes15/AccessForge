import { vi } from "vitest";

// Minimal stand-in for maplibre-gl, which needs WebGL that jsdom lacks. Use via:
// vi.mock("maplibre-gl", () => import("@/test/fake-maplibre"));
type MapEvent = {
  type?: string;
  error?: Error;
  lngLat?: { lat: number; lng: number };
  originalEvent?: Event;
};
type Handler = (event: MapEvent) => void;
type LngLatTuple = readonly [number, number];
type MapOptions = {
  container: HTMLElement;
  center?: LngLatTuple;
  zoom?: number;
  pitch?: number;
  style?: unknown;
  maxBounds?: [LngLatTuple, LngLatTuple];
  cooperativeGestures?: boolean;
};

export const fakeMapControl = {
  throwOnCreate: false,
  /** Where the camera is now; until a test sets it, the zoom the map opened at. */
  zoom: undefined as number | undefined,
  instances: [] as FakeMap[],
};
const DEFAULT_ZOOM = 13;

export function resetFakeMaplibre(): void {
  fakeMapControl.throwOnCreate = false;
  fakeMapControl.zoom = undefined;
  fakeMapControl.instances = [];
}

export const fakeBounds = (west = -180, south = -90, east = 180, north = 90) => ({
  contains: (): boolean => true,
  getWest: () => west,
  getSouth: () => south,
  getEast: () => east,
  getNorth: () => north,
});

export class FakeMap {
  readonly container: HTMLElement;
  readonly easeTo = vi.fn();
  readonly fitBounds = vi.fn();
  readonly setMaxBounds = vi.fn();
  readonly setPadding = vi.fn();
  /** The whole world is on screen. */
  readonly getBounds = vi.fn(() => fakeBounds());
  /** The one tile of the whole world: everything is on screen. */
  readonly coveringTiles = () => [{ canonical: { x: 0, y: 0, z: 0 } }];
  readonly cameraForBounds = vi.fn(() => ({ zoom: 15 }));
  readonly project = vi.fn(([lng, lat]: LngLatTuple) => ({ x: lng * 1e5, y: -lat * 1e5 }));
  readonly unproject = vi.fn(([x, y]: LngLatTuple) => ({ lng: x / 1e5, lat: -y / 1e5 }));
  readonly isMoving = vi.fn(() => false);
  readonly streets = { setData: vi.fn() };
  readonly addSource = vi.fn();
  readonly addImage = vi.fn();
  readonly moveLayer = vi.fn();
  readonly removeLayer = vi.fn();
  readonly setFilter = vi.fn();
  readonly setLayerZoomRange = vi.fn();
  readonly addLayer = vi.fn();
  readonly jumpTo = vi.fn();
  readonly flyTo = vi.fn();
  readonly stop = vi.fn(() => this.emit("moveend"));
  readonly setPaintProperty = vi.fn();
  readonly setLayoutProperty = vi.fn();
  readonly setSky = vi.fn();
  readonly setLight = vi.fn();
  readonly getLayer = vi.fn(() => undefined);
  readonly cooperativeGestures = {
    isEnabled: (): boolean => this.options.cooperativeGestures === true,
  };
  /** Layers in the loaded basemap style; tests add a building layer to exercise 3D buildings. */
  styleLayers: { id: string; type?: string; source?: string; "source-layer"?: string }[] = [];
  getStyle(): {
    layers: { id: string; type?: string; source?: string; "source-layer"?: string }[];
  } {
    return { layers: this.styleLayers };
  }
  readonly options: MapOptions;
  isRemoved = false;
  private hasStyle = false;
  private center: LngLatTuple;
  private readonly handlers = new Map<string, Handler[]>();
  private readonly singles = new Map<Handler, Handler>();

  constructor(options: MapOptions) {
    if (fakeMapControl.throwOnCreate) throw new Error("WebGL is not supported");
    this.options = options;
    this.container = options.container;
    this.center = options.center ?? [0, 0];
    fakeMapControl.instances.push(this);
  }

  addControl(): this {
    return this;
  }
  on(type: string, handler: Handler): this {
    this.handlers.set(type, [...(this.handlers.get(type) ?? []), handler]);
    return this;
  }
  once(type: string, handler: Handler): this {
    const single: Handler = (event) => {
      this.off(type, single);
      handler(event);
    };
    this.singles.set(handler, single);
    return this.on(type, single);
  }
  off(type: string, handler: Handler): this {
    this.handlers.set(
      type,
      (this.handlers.get(type) ?? []).filter(
        (item) => item !== handler && item !== this.singles.get(handler),
      ),
    );
    return this;
  }
  getSource(id: string): { setData: (data: unknown) => void } | undefined {
    return id === "streets" ? this.streets : undefined;
  }
  getCanvas(): HTMLElement {
    return this.container;
  }
  getContainer(): HTMLElement {
    return this.container;
  }
  getCenter(): { lng: number; lat: number } {
    return { lng: this.center[0], lat: this.center[1] };
  }
  getZoom(): number {
    return fakeMapControl.zoom ?? this.options.zoom ?? DEFAULT_ZOOM;
  }
  remove(): void {
    this.isRemoved = true;
  }
  emit(type: string, event: MapEvent = {}): void {
    // The real map always has its style before it reports "load".
    if (type === "load" && !this.hasStyle) this.emit("style.load");
    if (type === "style.load") this.hasStyle = true;
    (this.handlers.get(type) ?? []).forEach((handler) => handler({ type, ...event }));
  }
}

export class Marker {
  private readonly element: HTMLElement;
  private lngLat: LngLatTuple = [0, 0];
  private offset = { x: 0, y: 0 };

  constructor(options: { element: HTMLElement }) {
    this.element = options.element;
    // Like the real Marker: this class is what positions the element on the map.
    this.element.classList.add("maplibregl-marker");
  }
  setLngLat(lngLat: LngLatTuple): this {
    this.lngLat = lngLat;
    return this;
  }
  getLngLat(): LngLatTuple {
    return this.lngLat;
  }
  setOffset([x, y]: readonly [number, number]): this {
    this.offset = { x, y };
    return this;
  }
  getOffset(): { x: number; y: number } {
    return this.offset;
  }
  getElement(): HTMLElement {
    return this.element;
  }
  addTo(map: FakeMap): this {
    map.container.append(this.element);
    return this;
  }
  remove(): void {
    this.element.remove();
  }
}

export class NavigationControl {}
export class AttributionControl {}
export { FakeMap as Map };

export const setWorkerUrl = vi.fn();
