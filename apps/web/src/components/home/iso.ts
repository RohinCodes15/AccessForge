// The story's street corner, seen from above at an angle. On the ground, x runs down to the right
// and y down to the left; z goes up. Pure numbers, so the drawing can be checked without a screen.

const ACROSS = 0.866;
const DOWN = 0.44;

export type Point3 = readonly [x: number, y: number, z: number];
export type Box = {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly depth: number;
  readonly height: number;
};

const tidy = (value: number) => Number(value.toFixed(1));

/** Where a point of the street stands in the picture. */
export function project(x: number, y: number, z = 0): readonly [number, number] {
  return [tidy((x - y) * ACROSS), tidy((x + y) * DOWN - z)];
}

/** Lays a flat drawing on the ground: a circle becomes a pool of light, a square a paving slab. */
export const GROUND = `matrix(${ACROSS} ${DOWN} ${-ACROSS} ${DOWN} 0 0)`;

/** A flat shape through points in space, as a path. */
export function shape(...corners: readonly Point3[]): string {
  return `M${corners.map((corner) => project(...corner).join(" ")).join("L")}z`;
}

/** The three sides of a box that face the reader. */
export function boxFaces({ x, y, width, depth, height }: Box, base = 0) {
  const [right, near, top] = [x + width, y + depth, base + height];
  return {
    roof: shape([x, y, top], [right, y, top], [right, near, top], [x, near, top]),
    left: shape([x, near, base], [right, near, base], [right, near, top], [x, near, top]),
    right: shape([right, y, base], [right, near, base], [right, near, top], [right, y, top]),
  };
}

const PANE = { width: 7, height: 9, bay: 15, storey: 18, sill: 8 } as const;

export type Pane = {
  /** The wall it is in: "near" faces down the y axis, "right" along the x axis. */
  readonly wall: "near" | "right";
  /** Where it starts along that wall, and how high its sill is. */
  readonly from: number;
  readonly low: number;
};
export const PANE_SIZE = { width: PANE.width, height: PANE.height } as const;

/** Every window on the two walls that face the reader, storey by storey from the street up. */
export function panes({ x, y, width, depth, height }: Box): readonly Pane[] {
  const bays = (length: number) => {
    const count = Math.floor((length - 4) / PANE.bay);
    const margin = (length - count * PANE.bay) / 2 + (PANE.bay - PANE.width) / 2;
    return Array.from({ length: count }, (_, bay) => margin + bay * PANE.bay);
  };
  const storeys = Array.from(
    { length: Math.floor((height - 6) / PANE.storey) },
    (_, storey) => PANE.sill + storey * PANE.storey,
  );
  return storeys.flatMap((low) => [
    ...bays(width).map((at) => ({ wall: "near", from: x + at, low }) as const),
    ...bays(depth).map((at) => ({ wall: "right", from: y + at, low }) as const),
  ]);
}

/** A window as a path. */
export function panePath({ x, y, width, depth }: Box, { wall, from, low }: Pane): string {
  const [right, near, to, high] = [x + width, y + depth, from + PANE.width, low + PANE.height];
  return wall === "near"
    ? shape([from, near, low], [to, near, low], [to, near, high], [from, near, high])
    : shape([right, from, low], [right, to, low], [right, to, high], [right, from, high]);
}

export const windows = (box: Box): readonly string[] =>
  panes(box).map((pane) => panePath(box, pane));
