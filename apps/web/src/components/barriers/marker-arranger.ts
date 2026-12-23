import type { Map as MapLibreMap, Marker } from "maplibre-gl";
import type { LngLat } from "@/lib/barriers";
import { equityLevel } from "@/lib/equity";
import { STEM_PX } from "./barrier-marker";
import { SPREAD_ZOOM, isGroupingAt, layoutMarkers, type MarkerGroup } from "./marker-layout";

// Keeps the map's markers and clusters matched to the view. When a cluster breaks up, its markers
// slide out from where it stood; when markers join, the new cluster springs up in their place.

const CLUSTER_FIT_PADDING_PX = 64;
/** Grouping is checked at most this often while a zoom runs. */
const REGROUP_INTERVAL_MS = 80;
/** How far past the edges markers are kept, in screens, so a short drag uncovers no gap. */
const VIEW_MARGIN = 0.5;
type Offset = readonly [number, number];
type Cluster = {
  readonly ids: readonly string[];
  readonly marker: Marker;
  readonly at: LngLat;
  readonly offset: Offset;
};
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
  button.className = "af-cluster";
  button.setAttribute("aria-label", `${count} barriers close together. Zoom in to show each one.`);
  button.addEventListener("click", onOpen);
  const face = document.createElement("span");
  face.className = "af-cluster-face";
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
    zoom: Math.max(Math.min(SPREAD_ZOOM, camera?.zoom ?? 0), map.getZoom() + 1),
    animate: isAnimated,
  });
}

/**
 * Chooses the entrance of a marker that was put on the map just now. It plays on the inner pin,
 * never on the element MapLibre moves.
 */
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
  pin.classList.add(animation);
}

/** Where MapLibre draws a marker's centre: moved aside to clear its neighbours, and up by its stem. */
const lifted = ([x, y]: Offset): [number, number] => [x, y - STEM_PX];

/** Tells which places are on the screen or just off it. */
function viewOf(map: MapLibreMap): (at: LngLat) => boolean {
  const bounds = map.getBounds();
  const [west, south] = [bounds.getWest(), bounds.getSouth()];
  const [east, north] = [bounds.getEast(), bounds.getNorth()];
  const marginX = (east - west) * VIEW_MARGIN;
  const marginY = (north - south) * VIEW_MARGIN;
  return ({ lng, lat }) =>
    lng > west - marginX && lng < east + marginX && lat > south - marginY && lat < north + marginY;
}

const keyOf = (ids: readonly string[]) => [...ids].sort().join("|");

/**
 * Puts on the map the markers there is something to see of, and takes off the rest: MapLibre moves
 * every marker it holds in every frame, and a city can have thousands.
 */
export function createMarkerArranger({
  map,
  MarkerClass,
  markers,
  locations,
  selectedId,
  isAnimated,
}: ArrangerOptions) {
  let clusters: ReadonlyMap<string, Cluster> = new Map();
  /** The cluster each clustered barrier is in. */
  let clusterOf: ReadonlyMap<string, Cluster> = new Map();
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
    const isInView = viewOf(map);
    const points = [...locations]
      .filter(([id, at]) => pinned.has(id) || isInView(at))
      .map(([id, { lng, lat }]) => {
        const { x, y } = map.project([lng, lat]);
        return { id, x, y };
      });
    return layoutMarkers(points, pinned, isGroupingAt(map.getZoom(), points.length));
  }

  /** Pixels from a group's new place back to the cluster its markers were in, if they were. */
  function splitFrom(ids: readonly string[], at: LngLat, offset: Offset): Offset | null {
    const cluster = clusterOf.get(ids[0]!);
    if (!cluster || cluster.ids.length <= ids.length) return null;
    const from = map.project([cluster.at.lng, cluster.at.lat]);
    const to = map.project([at.lng, at.lat]);
    return [
      from.x + cluster.offset[0] - to.x - offset[0],
      from.y + cluster.offset[1] - to.y - offset[1],
    ];
  }

  /** The step of the members' mean equity score; nothing where none has a score. */
  function meanEquityLevel(ids: readonly string[]): number | null {
    const scores = ids.flatMap((id) => {
      const score = markers.get(id)?.getElement().dataset.equityScore;
      return score === undefined ? [] : [Number(score)];
    });
    if (!scores.length) return null;
    return equityLevel(scores.reduce((sum, score) => sum + score, 0) / scores.length);
  }

  function placeCluster({ ids, offset }: MarkerGroup): readonly [string, Cluster] {
    const key = keyOf(ids);
    const places = ids.flatMap((id) => locations.get(id) ?? []);
    const at = meanLocation(places);
    const kept = clusters.get(key);
    if (kept) {
      kept.marker.setOffset(lifted(offset));
      return [key, { ...kept, offset }];
    }
    const element = createClusterElement(ids.length, () => openCluster(map, places, isAnimated));
    const level = meanEquityLevel(ids);
    if (level) element.dataset.equity = String(level);
    const marker = new MarkerClass({ element, offset: lifted(offset) })
      .setLngLat([at.lng, at.lat])
      .addTo(map);
    const from = splitFrom(ids, at, offset);
    if (isAnimated) enter(marker, from ? "af-split" : "af-spring-in", from ?? undefined);
    return [key, { ids, marker, at, offset }];
  }

  function placeSingle({ ids, offset }: MarkerGroup): void {
    const [id] = ids;
    const marker = id === undefined ? undefined : markers.get(id);
    const at = id === undefined ? undefined : locations.get(id);
    if (!marker || !at) return;
    const element = marker.getElement();
    marker.setOffset(lifted(offset));
    if (element.isConnected) return;
    marker.addTo(map);
    const from = splitFrom(ids, at, offset);
    // The first markers drop in by themselves (barrier-marker.ts).
    if (isAnimated && grouping !== null)
      enter(marker, from ? "af-split" : "af-spring-in", from ?? undefined);
  }

  function arrange(groups: readonly MarkerGroup[]): void {
    const next = new Map(groups.filter(({ ids }) => ids.length > 1).map(placeCluster));
    const singles = groups.filter(({ ids }) => ids.length === 1);
    singles.forEach(placeSingle);
    const shown = new Set(singles.map(({ ids }) => ids[0]));
    markers.forEach((marker, id) => {
      if (!shown.has(id) && marker.getElement().isConnected) marker.remove();
    });
    clusters.forEach(({ marker }, key) => {
      if (!next.has(key)) marker.remove();
    });
    clusters = next;
    clusterOf = new Map(
      [...next.values()].flatMap((cluster) => cluster.ids.map((id) => [id, cluster] as const)),
    );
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
      clusterOf = new Map();
    },
  };
}
