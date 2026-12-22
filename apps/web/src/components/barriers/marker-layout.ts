// Barriers a few metres apart land on the same pixels. Zoomed out, such markers become one
// numbered button that zooms in; zoomed in, they are nudged apart so each can be clicked.

/** Least distance between marker centres: a 42 px beacon with its badges next to a 52 px cluster. */
export const MARKER_GAP_PX = 62;
/** From this zoom on, every barrier has its own marker. */
export const SPREAD_ZOOM = 18;
const SPREAD_PASSES = 80;
const GOLDEN_ANGLE = 2.4;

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
