import type { Map as MapLibreMap, Marker } from "maplibre-gl";
import type { LngLat } from "@/lib/barriers";

// Barriers a few metres apart land on the same pixels. Zoomed out, such markers become one
// numbered button that zooms in; zoomed in, they are nudged apart so each can be clicked.

/** Least distance between marker centres: a 40 px marker plus its source badge. */
export const MARKER_GAP_PX = 56;
/** From this zoom on, every barrier has its own marker. */
export const SPREAD_ZOOM = 18;
const SPREAD_PASSES = 80;
const CLUSTER_FIT_PADDING_PX = 64;
const GOLDEN_ANGLE = 2.4;
const CLUSTER_CLASS =
  "af-drop flex size-12 cursor-pointer items-center justify-center rounded-full border-[3px] border-surface bg-ink text-base font-bold text-surface shadow-lift outline-offset-4";

type ScreenPoint = { readonly id: string; readonly x: number; readonly y: number };
export type MarkerGroup = {
  readonly ids: readonly string[];
  /** Pixels to move the marker from where its place projects to. */
  readonly offset: readonly [number, number];
};
type Group = { readonly ids: readonly string[]; readonly x: number; readonly y: number };

function merged(a: Group, b: Group): Group {
  const total = a.ids.length + b.ids.length;
  const mean = (p: number, q: number) => (p * a.ids.length + q * b.ids.length) / total;
  return { ids: [...a.ids, ...b.ids], x: mean(a.x, b.x), y: mean(a.y, b.y) };
}

function grouped(points: readonly Group[]): readonly Group[] {
  const next = points.reduce<readonly Group[]>((groups, point) => {
    const near = groups.findIndex(
      (group) => Math.hypot(group.x - point.x, group.y - point.y) < MARKER_GAP_PX,
    );
    return near < 0
      ? [...groups, point]
      : groups.map((group, index) => (index === near ? merged(group, point) : group));
  }, []);
  // Merging moves a group's centre, which can bring it within reach of another.
  return next.length < points.length ? grouped(next) : next;
}

/** Groups (or only spreads) markers so no two centres are closer than MARKER_GAP_PX. */
export function layoutMarkers(
  points: readonly ScreenPoint[],
  pinned: ReadonlySet<string>,
  isGrouping: boolean,
): readonly MarkerGroup[] {
  const singles = points.map(({ id, x, y }): Group => ({ ids: [id], x, y }));
  const isPinned = (group: Group) => group.ids.some((id) => pinned.has(id));
  const free = singles.filter((group) => !isPinned(group));
  const groups = [...singles.filter(isPinned), ...(isGrouping ? grouped(free) : free)];
  const xs = groups.map((group) => group.x);
  const ys = groups.map((group) => group.y);
  for (let pass = 0; pass < SPREAD_PASSES; pass += 1) {
    let hasMoved = false;
    groups.forEach((a, i) => {
      groups.slice(i + 1).forEach((b, step) => {
        const j = i + 1 + step;
        const dx = xs[j]! - xs[i]!;
        const dy = ys[j]! - ys[i]!;
        const distance = Math.hypot(dx, dy);
        if (distance >= MARKER_GAP_PX - 0.5) return;
        const shareA = isPinned(a) ? 0 : isPinned(b) ? 1 : 0.5;
        const shareB = isPinned(b) ? 0 : 1 - shareA;
        if (shareA + shareB === 0) return;
        // Points at the very same spot have no direction between them; give each its own.
        const angle = distance > 0.01 ? Math.atan2(dy, dx) : j * GOLDEN_ANGLE;
        const push = MARKER_GAP_PX - distance;
        xs[i]! -= Math.cos(angle) * push * shareA;
        ys[i]! -= Math.sin(angle) * push * shareA;
        xs[j]! += Math.cos(angle) * push * shareB;
        ys[j]! += Math.sin(angle) * push * shareB;
        hasMoved = true;
      });
    });
    if (!hasMoved) break;
  }
  return groups.map(({ ids, x, y }, index) => ({
    ids,
    offset: [xs[index]! - x, ys[index]! - y],
  }));
}

function meanLocation(locations: readonly LngLat[]): LngLat {
  const mean = (pick: (point: LngLat) => number) =>
    locations.reduce((sum, point) => sum + pick(point), 0) / locations.length;
  return { lng: mean((point) => point.lng), lat: mean((point) => point.lat) };
}

function createClusterElement(count: number, onOpen: () => void): HTMLButtonElement {
  const button = document.createElement("button");
  button.type = "button";
  button.className = CLUSTER_CLASS;
  button.textContent = String(count);
  button.setAttribute("aria-label", `${count} barriers close together. Zoom in to show each one.`);
  button.addEventListener("click", onOpen);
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

/** Arranges the markers for the current view. Returns the cluster markers it added. */
export function arrangeMarkers(
  map: MapLibreMap,
  MarkerClass: typeof Marker,
  markers: ReadonlyMap<string, Marker>,
  locations: ReadonlyMap<string, LngLat>,
  selectedId: string | null,
  isAnimated: boolean,
): readonly Marker[] {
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
  return layoutMarkers(points, pinned, map.getZoom() < SPREAD_ZOOM).flatMap(({ ids, offset }) => {
    const members = ids.flatMap((id) => markers.get(id) ?? []);
    const isCluster = members.length > 1;
    members.forEach((marker) => {
      marker.getElement().hidden = isCluster;
      if (!isCluster) marker.setOffset([...offset]);
    });
    if (!isCluster) return [];
    const places = ids.flatMap((id) => locations.get(id) ?? []);
    const { lng, lat } = meanLocation(places);
    const element = createClusterElement(ids.length, () => openCluster(map, places, isAnimated));
    return [new MarkerClass({ element, offset: [...offset] }).setLngLat([lng, lat]).addTo(map)];
  });
}
