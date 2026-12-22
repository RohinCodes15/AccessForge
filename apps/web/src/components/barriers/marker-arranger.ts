import type { Map as MapLibreMap, Marker } from "maplibre-gl";
import type { LngLat } from "@/lib/barriers";
import { SPREAD_ZOOM, layoutMarkers, type MarkerGroup } from "./marker-layout";

// Keeps the map's markers and clusters matched to the view. When a cluster breaks up, its markers
// slide out from where it stood; when markers join, the new cluster springs up in their place.

const CLUSTER_FIT_PADDING_PX = 64;
/** Grouping is checked at most this often while a zoom runs. */
const REGROUP_INTERVAL_MS = 80;
const CLUSTER_CLASS = "group size-12 cursor-pointer rounded-full outline-offset-4 hover:z-10";
const CLUSTER_FACE_CLASS =
  "flex size-full items-center justify-center rounded-full border-[3px] border-marker bg-ink font-display text-xl font-bold text-surface shadow-lift";

type Offset = readonly [number, number];
type Cluster = { readonly marker: Marker; readonly at: LngLat; readonly offset: Offset };
type ArrangerOptions = {
  readonly map: MapLibreMap;
  readonly MarkerClass: typeof Marker;
  readonly markers: ReadonlyMap<string, Marker>;
  readonly locations: ReadonlyMap<string, LngLat>;
  readonly selectedId: string | null;
  readonly isAnimated: boolean;
};

function meanLocation(locations: readonly LngLat[]): LngLat {
  const mean = (pick: (point: LngLat) => number) =>
    locations.reduce((sum, point) => sum + pick(point), 0) / locations.length;
  return { lng: mean((point) => point.lng), lat: mean((point) => point.lat) };
}

function createClusterElement(count: number, onOpen: () => void): HTMLButtonElement {
  const button = document.createElement("button");
  button.type = "button";
  button.className = CLUSTER_CLASS;
  button.setAttribute("aria-label", `${count} barriers close together. Zoom in to show each one.`);
  button.addEventListener("click", onOpen);
  const face = document.createElement("span");
  face.className = CLUSTER_FACE_CLASS;
  face.textContent = String(count);
  button.append(face);
  return button;
}

function openCluster(map: MapLibreMap, locations: readonly LngLat[], isAnimated: boolean): void {
  const lngs = locations.map((point) => point.lng);
  const lats = locations.map((point) => point.lat);
  const camera = map.cameraForBounds(
    [
      [Math.min(...lngs), Math.min(...lats)],
      [Math.max(...lngs), Math.max(...lats)],
    ],
    { padding: CLUSTER_FIT_PADDING_PX },
  );
  const center = meanLocation(locations);
  // The button is about to be replaced by the markers it stood for; keep focus on the map.
  map.getCanvas().focus({ preventScroll: true });
  map.easeTo({
    center: [center.lng, center.lat],
    // Always at least one step closer, so pressing repeatedly ends with separate markers.
    zoom: Math.min(SPREAD_ZOOM, Math.max(camera?.zoom ?? 0, map.getZoom() + 1)),
    animate: isAnimated,
  });
}

/** Restarts one entrance on a marker's inner pin, never on the element MapLibre moves. */
function enter(
  marker: Marker,
  animation: "af-split" | "af-spring-in",
  from: Offset = [0, 0],
): void {
  const pin = marker.getElement().firstElementChild;
  if (!(pin instanceof HTMLElement)) return;
  pin.classList.remove("af-drop", "af-split", "af-spring-in");
  pin.style.animationDelay = "";
  pin.style.setProperty("--split-x", `${from[0]}px`);
  pin.style.setProperty("--split-y", `${from[1]}px`);
  // Reading the size makes the browser notice the removal, so the animation starts again.
  void pin.offsetWidth;
  pin.classList.add(animation);
}

const keyOf = (ids: readonly string[]) => [...ids].sort().join("|");

export function createMarkerArranger({
  map,
  MarkerClass,
  markers,
  locations,
  selectedId,
  isAnimated,
}: ArrangerOptions) {
  let clusters: ReadonlyMap<string, Cluster> = new Map();
  let grouping: string | null = null;
  let checkedAt = 0;

  function currentGroups(): readonly MarkerGroup[] {
    const focused = document.activeElement;
    // The selected and the focused marker never vanish into a group.
    const pinned = new Set(
      [...markers]
        .filter(([id, marker]) => id === selectedId || marker.getElement() === focused)
        .map(([id]) => id),
    );
    const points = [...locations].map(([id, { lng, lat }]) => {
      const { x, y } = map.project([lng, lat]);
      return { id, x, y };
    });
    return layoutMarkers(points, pinned, map.getZoom() < SPREAD_ZOOM);
  }

  /** Pixels from a group's new place back to the cluster its markers were in, if they were. */
  function splitFrom(ids: readonly string[], at: LngLat, offset: Offset): Offset | null {
    const before = [...clusters].find(([key]) => key.split("|").includes(ids[0]!));
    if (!before || before[0].split("|").length <= ids.length) return null;
    const [, cluster] = before;
    const from = map.project([cluster.at.lng, cluster.at.lat]);
    const to = map.project([at.lng, at.lat]);
    return [
      from.x + cluster.offset[0] - to.x - offset[0],
      from.y + cluster.offset[1] - to.y - offset[1],
    ];
  }

  function placeCluster({ ids, offset }: MarkerGroup): readonly [string, Cluster] {
    const key = keyOf(ids);
    const places = ids.flatMap((id) => locations.get(id) ?? []);
    const at = meanLocation(places);
    const kept = clusters.get(key);
    if (kept) {
      kept.marker.setOffset([...offset]);
      return [key, { ...kept, offset }];
    }
    const element = createClusterElement(ids.length, () => openCluster(map, places, isAnimated));
    const marker = new MarkerClass({ element, offset: [...offset] })
      .setLngLat([at.lng, at.lat])
      .addTo(map);
    const from = splitFrom(ids, at, offset);
    if (isAnimated) enter(marker, from ? "af-split" : "af-spring-in", from ?? undefined);
    return [key, { marker, at, offset }];
  }

  function placeSingle({ ids, offset }: MarkerGroup): void {
    const [id] = ids;
    const marker = id === undefined ? undefined : markers.get(id);
    const at = id === undefined ? undefined : locations.get(id);
    if (!marker || !at) return;
    const element = marker.getElement();
    const from = element.hidden ? splitFrom(ids, at, offset) : null;
    element.hidden = false;
    marker.setOffset([...offset]);
    if (from && isAnimated) enter(marker, "af-split", from);
  }

  function arrange(groups: readonly MarkerGroup[]): void {
    const next = new Map(groups.filter(({ ids }) => ids.length > 1).map(placeCluster));
    groups.forEach((group) => {
      if (group.ids.length === 1) placeSingle(group);
      else
        group.ids.forEach((id) => {
          const marker = markers.get(id);
          if (marker) marker.getElement().hidden = true;
        });
    });
    clusters.forEach(({ marker }, key) => {
      if (!next.has(key)) marker.remove();
    });
    clusters = next;
    grouping = groups
      .map(({ ids }) => keyOf(ids))
      .sort()
      .join("/");
  }

  return {
    /** During a zoom: only acts when markers join or part, so nothing jitters in between. */
    regroup(): void {
      const now = performance.now();
      if (now - checkedAt < REGROUP_INTERVAL_MS) return;
      checkedAt = now;
      const groups = currentGroups();
      const next = groups
        .map(({ ids }) => keyOf(ids))
        .sort()
        .join("/");
      if (next !== grouping) arrange(groups);
    },
    /** Once the view is still: places everything exactly. */
    settle(): void {
      arrange(currentGroups());
    },
    dispose(): void {
      clusters.forEach(({ marker }) => marker.remove());
      clusters = new Map();
    },
  };
}
