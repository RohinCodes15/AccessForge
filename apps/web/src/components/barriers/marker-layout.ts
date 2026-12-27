// Barriers a few metres apart land on the same pixels. Zoomed out, such markers become one
// numbered button that zooms in; zoomed in, they are nudged apart so each can be clicked.

/** A marker of one barrier is this wide. */
export const MARKER_PX = 52;
/** Room for a marker's badges and stem between it and the next one. */
const CLEARANCE_PX = 14;
/** Least distance between the middles of two single markers. */
export const MARKER_GAP_PX = MARKER_PX + CLEARANCE_PX;
/** The more barriers in a group, the wider it is, so the crowded places are seen first. */
const GROUP_SIZES = [
  { from: 100, px: 82 },
  { from: 25, px: 72 },
  { from: 10, px: 62 },
  { from: 5, px: 54 },
  { from: 2, px: 48 },
] as const;
/** How wide the marker of this many barriers is. */
export const markerSize = (count: number): number =>
  GROUP_SIZES.find(({ from }) => count >= from)?.px ?? MARKER_PX;
/** No two markers ever have to be further apart than this. */
const WIDEST_GAP_PX = GROUP_SIZES[0].px + CLEARANCE_PX;
/** From this zoom on, every barrier has its own marker, unless there are too many in view. */
export const SPREAD_ZOOM = 18;
/** More than this many would push each other far from where they belong. */
const SPREAD_MOST = 80;
const SPREAD_PASSES = 80;
const GOLDEN_ANGLE = 2.4;

type ScreenPoint = { readonly id: string; readonly x: number; readonly y: number };
export type MarkerGroup = {
  readonly ids: readonly string[];
  /** Pixels to move the marker from where its place projects to. */
  readonly offset: readonly [number, number];
};
type Group = { readonly ids: readonly string[]; readonly x: number; readonly y: number };

/** Least distance between the middles of two markers. */
const gapBetween = (a: Group, b: Group): number =>
  (markerSize(a.ids.length) + markerSize(b.ids.length)) / 2 + CLEARANCE_PX;

function merged(a: Group, b: Group): Group {
  const total = a.ids.length + b.ids.length;
  const mean = (p: number, q: number) => (p * a.ids.length + q * b.ids.length) / total;
  return { ids: [...a.ids, ...b.ids], x: mean(a.x, b.x), y: mean(a.y, b.y) };
}

/** Rows of squares are numbered this far apart, so every square has a number of its own. */
const ROW_STRIDE = 2 ** 21;

/**
 * Markers sorted into squares of WIDEST_GAP_PX, so only the nine squares around one need a look.
 * Comparing every pair would hold the page up for seconds in a city with thousands.
 */
function createSquares() {
  const squares = new Map<number, number[]>();
  const squareOf = (x: number, y: number) =>
    Math.floor(y / WIDEST_GAP_PX) * ROW_STRIDE + Math.floor(x / WIDEST_GAP_PX);
  return {
    add(index: number, x: number, y: number): void {
      const square = squares.get(squareOf(x, y));
      if (square) square.push(index);
      else squares.set(squareOf(x, y), [index]);
    },
    remove(index: number, x: number, y: number): void {
      const square = squareOf(x, y);
      squares.set(square, squares.get(square)?.filter((other) => other !== index) ?? []);
    },
    around(x: number, y: number): readonly number[] {
      const middle = squareOf(x, y);
      return [-ROW_STRIDE, 0, ROW_STRIDE].flatMap((down) =>
        [-1, 0, 1].flatMap((right) => squares.get(middle + down + right) ?? []),
      );
    },
  };
}

function grouped(points: readonly Group[]): readonly Group[] {
  const groups: Group[] = [];
  const squares = createSquares();
  points.forEach((point) => {
    const near = squares
      .around(point.x, point.y)
      .filter((index) => {
        const group = groups[index]!;
        return Math.hypot(group.x - point.x, group.y - point.y) < gapBetween(group, point);
      })
      .reduce((first, index) => Math.min(first, index), groups.length);
    const before = groups[near];
    if (before) squares.remove(near, before.x, before.y);
    const group = before ? merged(before, point) : point;
    groups[near] = group;
    squares.add(near, group.x, group.y);
  });
  // Merging moves a group's centre, which can bring it within reach of another.
  return groups.length < points.length ? grouped(groups) : groups;
}

/** Whether markers close together become one numbered button. */
export function isGroupingAt(zoom: number, count: number): boolean {
  return zoom < SPREAD_ZOOM || count > SPREAD_MOST;
}

/** Groups (or only spreads) markers so no two of them touch. */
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
    const squares = createSquares();
    xs.forEach((x, index) => squares.add(index, x, ys[index]!));
    groups.forEach((a, i) => {
      for (const j of squares.around(xs[i]!, ys[i]!)) {
        if (j <= i) continue;
        const b = groups[j]!;
        const dx = xs[j]! - xs[i]!;
        const dy = ys[j]! - ys[i]!;
        const distance = Math.hypot(dx, dy);
        const gap = gapBetween(a, b);
        if (distance >= gap - 0.5) continue;
        const shareA = isPinned(a) ? 0 : isPinned(b) ? 1 : 0.5;
        const shareB = isPinned(b) ? 0 : 1 - shareA;
        if (shareA + shareB === 0) continue;
        // Points at the very same spot have no direction between them; give each its own.
        const angle = distance > 0.01 ? Math.atan2(dy, dx) : j * GOLDEN_ANGLE;
        const push = gap - distance;
        xs[i]! -= Math.cos(angle) * push * shareA;
        ys[i]! -= Math.sin(angle) * push * shareA;
        xs[j]! += Math.cos(angle) * push * shareB;
        ys[j]! += Math.sin(angle) * push * shareB;
        hasMoved = true;
      }
    });
    if (!hasMoved) break;
  }
  return groups.map(({ ids, x, y }, index) => ({
    ids,
    offset: [xs[index]! - x, ys[index]! - y],
  }));
}
