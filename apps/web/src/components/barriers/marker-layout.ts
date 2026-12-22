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

function cellKey(cx: number, cy: number): string {
  return `${cx},${cy}`;
}

function merged(a: Group, b: Group): Group {
  const total = a.ids.length + b.ids.length;
  const mean = (p: number, q: number) => (p * a.ids.length + q * b.ids.length) / total;
  return { ids: [...a.ids, ...b.ids], x: mean(a.x, b.x), y: mean(a.y, b.y) };
}

function grouped(points: readonly Group[]): readonly Group[] {
  const groups: Group[] = [];
  const grid = new Map<string, number[]>();

  for (const point of points) {
    const cx = Math.floor(point.x / MARKER_GAP_PX);
    const cy = Math.floor(point.y / MARKER_GAP_PX);
    let near = -1;
    for (let dx = -1; dx <= 1 && near < 0; dx += 1) {
      for (let dy = -1; dy <= 1 && near < 0; dy += 1) {
        const bucket = grid.get(cellKey(cx + dx, cy + dy));
        if (!bucket) continue;
        for (const index of bucket) {
          const group = groups[index]!;
          if (Math.hypot(group.x - point.x, group.y - point.y) < MARKER_GAP_PX) {
            near = index;
            break;
          }
        }
      }
    }
    if (near < 0) {
      const idx = groups.length;
      groups.push(point);
      const key = cellKey(cx, cy);
      const bucket = grid.get(key);
      if (bucket) bucket.push(idx);
      else grid.set(key, [idx]);
    } else {
      const updated = merged(groups[near]!, point);
      groups[near] = updated;
      const newKey = cellKey(
        Math.floor(updated.x / MARKER_GAP_PX),
        Math.floor(updated.y / MARKER_GAP_PX),
      );
      const bucket = grid.get(newKey);
      if (!bucket) grid.set(newKey, [near]);
      else if (!bucket.includes(near)) bucket.push(near);
    }
  }
  // Merging moves a group's centre, which can bring it within reach of another.
  return groups.length < points.length ? grouped(groups) : groups;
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
  const pinnedFlags = groups.map(isPinned);
  const xs = groups.map((group) => group.x);
  const ys = groups.map((group) => group.y);

  for (let pass = 0; pass < SPREAD_PASSES; pass += 1) {
    let hasMoved = false;
    const grid = new Map<string, number[]>();
    for (let i = 0; i < groups.length; i += 1) {
      const key = cellKey(Math.floor(xs[i]! / MARKER_GAP_PX), Math.floor(ys[i]! / MARKER_GAP_PX));
      const bucket = grid.get(key);
      if (bucket) bucket.push(i);
      else grid.set(key, [i]);
    }
    for (let i = 0; i < groups.length; i += 1) {
      const cx = Math.floor(xs[i]! / MARKER_GAP_PX);
      const cy = Math.floor(ys[i]! / MARKER_GAP_PX);
      for (let dx = -1; dx <= 1; dx += 1) {
        for (let dy = -1; dy <= 1; dy += 1) {
          const bucket = grid.get(cellKey(cx + dx, cy + dy));
          if (!bucket) continue;
          for (const j of bucket) {
            if (j <= i) continue;
            const dxPx = xs[j]! - xs[i]!;
            const dyPx = ys[j]! - ys[i]!;
            const distance = Math.hypot(dxPx, dyPx);
            if (distance >= MARKER_GAP_PX - 0.5) continue;
            const shareA = pinnedFlags[i] ? 0 : pinnedFlags[j] ? 1 : 0.5;
            const shareB = pinnedFlags[j] ? 0 : 1 - shareA;
            if (shareA + shareB === 0) continue;
            // Points at the very same spot have no direction between them; give each its own.
            const angle = distance > 0.01 ? Math.atan2(dyPx, dxPx) : j * GOLDEN_ANGLE;
            const push = MARKER_GAP_PX - distance;
            xs[i]! -= Math.cos(angle) * push * shareA;
            ys[i]! -= Math.sin(angle) * push * shareA;
            xs[j]! += Math.cos(angle) * push * shareB;
            ys[j]! += Math.sin(angle) * push * shareB;
            hasMoved = true;
          }
        }
      }
    }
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
  let minLng = Infinity;
  let maxLng = -Infinity;
  let minLat = Infinity;
  let maxLat = -Infinity;
  for (const point of locations) {
    if (point.lng < minLng) minLng = point.lng;
    if (point.lng > maxLng) maxLng = point.lng;
    if (point.lat < minLat) minLat = point.lat;
    if (point.lat > maxLat) maxLat = point.lat;
  }
  const camera = map.cameraForBounds(
    [
      [minLng, minLat],
      [maxLng, maxLat],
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

/** Arranges the markers for the current view, lazily mounting unclustered markers only. */
export function arrangeMarkers(
  map: MapLibreMap,
  MarkerClass: typeof Marker,
  markers: Map<string, Marker>,
  locations: ReadonlyMap<string, LngLat>,
  createMarker: (id: string) => Marker | null,
  selectedId: string | null,
  isAnimated: boolean,
): readonly Marker[] {
  const focused = document.activeElement;
  // The selected and the focused marker never vanish into a group.
  const pinned = new Set<string>();
  if (selectedId && locations.has(selectedId)) pinned.add(selectedId);
  markers.forEach((marker, id) => {
    if (marker.getElement() === focused) pinned.add(id);
  });

  const points = [...locations].map(([id, { lng, lat }]) => {
    const { x, y } = map.project([lng, lat]);
    return { id, x, y };
  });

  const visibleSingles = new Set<string>();
  const clusters: Marker[] = [];

  for (const { ids, offset } of layoutMarkers(points, pinned, map.getZoom() < SPREAD_ZOOM)) {
    const isCluster = ids.length > 1;
    if (!isCluster) {
      const id = ids[0]!;
      visibleSingles.add(id);
      let marker = markers.get(id);
      if (!marker) {
        const created = createMarker(id);
        if (!created) continue;
        markers.set(id, created);
        marker = created;
      }
      marker.getElement().hidden = false;
      marker.setOffset([...offset]);
      continue;
    }
    const places = ids.flatMap((id) => locations.get(id) ?? []);
    if (places.length === 0) continue;
    const { lng, lat } = meanLocation(places);
    const element = createClusterElement(ids.length, () => openCluster(map, places, isAnimated));
    clusters.push(
      new MarkerClass({ element, offset: [...offset] }).setLngLat([lng, lat]).addTo(map),
    );
  }

  // Unmount clustered markers so thousands of hidden buttons do not bloat the DOM.
  for (const [id, marker] of markers) {
    if (!visibleSingles.has(id)) {
      marker.remove();
      markers.delete(id);
    }
  }
  return clusters;
}
