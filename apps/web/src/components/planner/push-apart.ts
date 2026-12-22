type Point = { readonly x: number; readonly y: number };

/** Enough for a pile of a dozen marks to settle. */
const ROUNDS = 40;

/** Moves marks that stand closer than `gap` away from each other, a little at a time. */
export function pushApart(points: readonly Point[], gap: number): readonly Point[] {
  const settle = (placed: readonly Point[]) =>
    placed.map((point, index) =>
      placed.reduce<Point>((moved, other, otherIndex) => {
        const dx = point.x - other.x;
        const dy = point.y - other.y;
        const distance = Math.hypot(dx, dy);
        if (index === otherIndex || distance >= gap) return moved;
        const push = (gap - distance) / 2;
        // Marks in the same place have no direction of their own: they part sideways.
        const [toX, toY] =
          distance > 0 ? [dx / distance, dy / distance] : [index < otherIndex ? -1 : 1, 0];
        return { x: moved.x + toX * push, y: moved.y + toY * push };
      }, point),
    );
  return Array.from({ length: ROUNDS }).reduce<readonly Point[]>(settle, points);
}
