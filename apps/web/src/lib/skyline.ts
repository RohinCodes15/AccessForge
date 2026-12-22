import { DECIMETRES, outline, type CityModel } from "./city-model";
import { seededRandom } from "./random";

/** The drawing's size in its own units. It is stretched to the width of the page. */
export const SKYLINE_WIDTH = 480;
export const SKYLINE_HEIGHT = 100;
/** Under 1, so a city of low roofs still has a readable outline beside its few towers. */
const HEIGHT_POWER = 0.62;
/** Streets between buildings show ground, never less than this. */
const MIN_ROOF = 3;

type SkylineLayer = {
  readonly path: string;
  /** The lit windows as strokes as thick as a window is high, in groups from west to east. */
  readonly windows: readonly string[];
};

/** A window, and the grid it sits on over the front of a building. */
export const WINDOW = { width: 1.5, height: 2.4 } as const;
const GRID = { column: 3.6, floor: 5.4, margin: 3 } as const;
/** From a front with a few late lights to one where half the people are home. */
const LIT_SHARE = { least: 0.12, most: 0.5 } as const;
const WINDOW_SEED = 7;
const WINDOW_GROUPS = 32;
/** How many groups a window can stray from its place in line, so the lights have no hard edge. */
const STRAY = 2;

/** Neighbouring columns with the same roof, read as one building's front. */
function fronts(heights: readonly number[]) {
  const starts = heights.flatMap((height, x) => (x > 0 && heights[x - 1] === height ? [] : [x]));
  return starts.map((from, index) => ({
    from,
    to: starts[index + 1] ?? heights.length,
    roof: heights[from]!,
  }));
}

function stepPath(heights: readonly number[]): string {
  const steps = fronts(heights).map(
    ({ from, roof }) => `H${from}V${(SKYLINE_HEIGHT - roof).toFixed(1)}`,
  );
  return `M0 ${SKYLINE_HEIGHT}${steps.join("")}H${SKYLINE_WIDTH}V${SKYLINE_HEIGHT}z`;
}

function litWindows(heights: readonly number[]): readonly string[] {
  const random = seededRandom(WINDOW_SEED);
  const windows = fronts(heights).flatMap(({ from, to, roof }) => {
    const columns = Math.floor((to - from) / GRID.column);
    const floors = Math.floor((roof - GRID.margin) / GRID.floor);
    const share = LIT_SHARE.least + random() * (LIT_SHARE.most - LIT_SHARE.least);
    const left = (from + to - (columns - 1) * GRID.column - WINDOW.width) / 2;
    const top = SKYLINE_HEIGHT - roof + GRID.margin;
    return Array.from({ length: Math.max(0, columns * floors) }, (_, index) => ({
      x: left + (index % columns) * GRID.column,
      y: top + Math.floor(index / columns) * GRID.floor,
    }))
      .filter(() => random() < share)
      .map(({ x, y }) => ({
        path: `M${x.toFixed(1)} ${y.toFixed(1)}h${WINDOW.width}`,
        place: Math.floor((x / SKYLINE_WIDTH) * WINDOW_GROUPS + (random() - 0.5) * STRAY),
      }));
  });
  return Array.from({ length: WINDOW_GROUPS }, (_, group) =>
    windows
      .filter(({ place }) => Math.min(WINDOW_GROUPS - 1, Math.max(0, place)) === group)
      .map(({ path }) => path)
      .join(""),
  );
}

/** The real outline of a city's buildings seen from the south, far rows first. */
export function skylineLayers(model: CityModel, layerCount = 3): readonly SkylineLayer[] {
  const reach = model.radius * DECIMETRES;
  const column = (x: number) =>
    Math.min(
      SKYLINE_WIDTH - 1,
      Math.max(0, Math.floor(((x + reach) / (2 * reach)) * SKYLINE_WIDTH)),
    );
  const tallest = Math.max(...model.buildings.map(([height]) => height!));
  const rows = Array.from({ length: layerCount }, () => new Float64Array(SKYLINE_WIDTH));

  for (const building of model.buildings) {
    const points = outline(building);
    const xs = points.map(([x]) => x);
    const north = points.reduce((sum, [, y]) => sum + y, 0) / points.length;
    // Row 0 is the far, northern end.
    const share = Math.min(0.999, Math.max(0, (reach - north) / (2 * reach)));
    const row = rows[Math.floor(share * layerCount)]!;
    const roof = Math.pow(building[0]! / tallest, HEIGHT_POWER) * SKYLINE_HEIGHT;
    for (let x = column(Math.min(...xs)); x <= column(Math.max(...xs)); x += 1) {
      row[x] = Math.max(row[x]!, roof);
    }
  }

  return rows.map((row) => {
    const heights = Array.from(row, (roof) => Math.max(MIN_ROOF, Math.round(roof * 10) / 10));
    return { path: stepPath(heights), windows: litWindows(heights) };
  });
}
