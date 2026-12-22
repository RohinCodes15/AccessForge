// Barriers a few metres apart land on the same pixels. Zoomed out, such markers become one
// numbered button that zooms in; zoomed in, they are nudged apart so each can be clicked.

/** Least distance between marker centres: a 42 px beacon with its badges next to a 52 px cluster. */
export const MARKER_GAP_PX = 62;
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

function merged(a: Group, b: Group): Group {
  const total = a.ids.length + b.ids.length;
  const mean = (p: number, q: number) => (p * a.ids.length + q * b.ids.length) / total;
  return { ids: [...a.ids, ...b.ids], x: mean(a.x, b.x), y: mean(a.y, b.y) };
}

/** Rows of squares are numbered this far apart, so every square has a number of its own. */
const ROW_STRIDE = 2 ** 21;

/**
 * Markers sorted into squares of MARKER_GAP_PX, so only the nine squares around one need a look.
 * Comparing every pair would hold the page up for seconds in a city with thousands.
 */
function createSquares() {
  const squares = new Map<number, number[]>();
  const squareOf = (x: number, y: number) =>
    Math.floor(y / MARKER_GAP_PX) * ROW_STRIDE + Math.floor(x / MARKER_GAP_PX);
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
        const { x, y } = groups[index]!;
        return Math.hypot(x - point.x, y - point.y) < MARKER_GAP_PX;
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
    const squares = createSquares();
    xs.forEach((x, index) => squares.add(index, x, ys[index]!));
    groups.forEach((a, i) => {
      for (const j of squares.around(xs[i]!, ys[i]!)) {
        if (j <= i) continue;
        const b = groups[j]!;
        const dx = xs[j]! - xs[i]!;
        const dy = ys[j]! - ys[i]!;
        const distance = Math.hypot(dx, dy);
        if (distance >= MARKER_GAP_PX - 0.5) continue;
        const shareA = isPinned(a) ? 0 : isPinned(b) ? 1 : 0.5;
        const shareB = isPinned(b) ? 0 : 1 - shareA;
        if (shareA + shareB === 0) continue;
        // Points at the very same spot have no direction between them; give each its own.
        const angle = distance > 0.01 ? Math.atan2(dy, dx) : j * GOLDEN_ANGLE;
        const push = MARKER_GAP_PX - distance;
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
