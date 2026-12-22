import type { MultiLineString, Position } from "geojson";

// Partial routes, for drawing one along its length or uncovering it from the left.

const between = (from: Position, to: Position, share: number): Position => [
  from[0]! + (to[0]! - from[0]!) * share,
  from[1]! + (to[1]! - from[1]!) * share,
];

const legsOf = (part: readonly Position[]) =>
  part.slice(1).map((to, index) => ({ from: part[index]!, to }));

/** Degrees of longitude shrink away from the equator; this keeps drawing speed even. */
function legLength(from: Position, to: Position): number {
  const shrink = Math.cos((from[1]! * Math.PI) / 180);
  return Math.hypot((to[0]! - from[0]!) * shrink, to[1]! - from[1]!);
}

/** The first share (0 to 1) of a route, measured along it. */
export function drawnTo(route: MultiLineString, share: number): MultiLineString {
  const legs = route.coordinates.flatMap(legsOf);
  const lengths = legs.map(({ from, to }) => legLength(from, to));
  let left = lengths.reduce((sum, length) => sum + length, 0) * share;
  const coordinates = legs.flatMap(({ from, to }, index) => {
    const length = lengths[index]!;
    if (left <= 0) return [];
    const part = [from, left >= length ? to : between(from, to, left / length)];
    left -= length;
    return [part];
  });
  return { type: "MultiLineString", coordinates };
}

/** The part of a route left of a vertical line on screen. */
export function leftOf(
  route: MultiLineString,
  limit: number,
  screenX: (position: Position) => number,
): MultiLineString {
  const coordinates = route.coordinates.flatMap(legsOf).flatMap(({ from, to }) => {
    const [a, b] = [screenX(from), screenX(to)];
    if (a > limit && b > limit) return [];
    if (a <= limit && b <= limit) return [[from, to]];
    const edge = between(from, to, (limit - a) / (b - a));
    return [a <= limit ? [from, edge] : [edge, to]];
  });
  return { type: "MultiLineString", coordinates };
}
