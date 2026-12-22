export type MapPoint = { readonly id: string; readonly label: string; readonly at: Point };
type Point = readonly [x: number, y: number];
type Box = readonly [left: number, top: number, right: number, bottom: number];
export type PlacedLabel = {
  readonly id: string;
  readonly text: string;
  readonly x: number;
  readonly y: number;
  readonly anchor: "start" | "middle" | "end";
};

/** A little more than the widest of our letters needs on average, as a share of the type size. */
const LETTER_WIDTH = 0.58;
const overlaps = (a: Box, b: Box) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];

/**
 * A name beside each point: right of it, or left, below or above when something is in the way. A
 * name that fits nowhere is left out, so names never run into each other. `y` is the baseline.
 */
export function placeLabels(
  points: readonly MapPoint[],
  size: { readonly type: number; readonly dot: number; readonly width: number },
): readonly PlacedLabel[] {
  const { type, dot, width } = size;
  const gap = dot + type * 0.35;
  const dots = points.map(({ at: [x, y] }): Box => [x - dot, y - dot, x + dot, y + dot]);
  return points.reduce<{ taken: readonly Box[]; labels: readonly PlacedLabel[] }>(
    ({ taken, labels }, { id, label, at: [x, y] }) => {
      const length = label.length * type * LETTER_WIDTH;
      const middle = y + type * 0.35;
      const candidates = [
        { x: x + gap, y: middle, anchor: "start", left: x + gap },
        { x: x - gap, y: middle, anchor: "end", left: x - gap - length },
        { x, y: y + gap + type * 0.8, anchor: "middle", left: x - length / 2 },
        { x, y: y - gap, anchor: "middle", left: x - length / 2 },
      ] as const;
      for (const { left, ...place } of candidates) {
        const box: Box = [left, place.y - type * 0.8, left + length, place.y + type * 0.25];
        if (left < 0 || left + length > width || taken.some((other) => overlaps(box, other)))
          continue;
        return { taken: [...taken, box], labels: [...labels, { id, text: label, ...place }] };
      }
      return { taken, labels };
    },
    { taken: dots, labels: [] },
  ).labels;
}
