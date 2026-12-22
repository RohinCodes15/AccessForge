type Point = readonly [number, number];

/** Keeps the points that stand at least `gap` apart, in order, so markers never pile up. */
export function spreadOut(points: readonly Point[], gap: number): readonly Point[] {
  return points.reduce<readonly Point[]>(
    (kept, point) =>
      kept.some(([x, y]) => Math.hypot(x - point[0], y - point[1]) < gap)
        ? kept
        : [...kept, point],
    [],
  );
}
