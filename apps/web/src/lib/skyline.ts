import { DECIMETRES, outline, type CityModel } from "./city-model";

/** The drawing's size in its own units. It is stretched to the width of the page. */
export const SKYLINE_WIDTH = 480;
export const SKYLINE_HEIGHT = 100;
/** Under 1, so a city of low roofs still has a readable outline beside its few towers. */
const HEIGHT_POWER = 0.62;
/** Streets between buildings show ground, never less than this. */
const MIN_ROOF = 3;

export type SkylineLayer = {
  readonly path: string;
  /** The tallest roofs of this row, where lit windows go: x and roof height in drawing units. */
  readonly roofs: readonly (readonly [number, number])[];
};

const WINDOW_SPACING = 14;

function stepPath(heights: readonly number[]): string {
  const steps = heights.flatMap((height, x) =>
    x > 0 && heights[x - 1] === height ? [] : [`H${x}V${(SKYLINE_HEIGHT - height).toFixed(1)}`],
  );
  return `M0 ${SKYLINE_HEIGHT}${steps.join("")}H${SKYLINE_WIDTH}V${SKYLINE_HEIGHT}z`;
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
    const roofs: [number, number][] = [];
    for (let x = 0; x < SKYLINE_WIDTH; x += WINDOW_SPACING) {
      const span = heights.slice(x, x + WINDOW_SPACING);
      const top = Math.max(...span);
      roofs.push([x + span.indexOf(top), top]);
    }
    return { path: stepPath(heights), roofs };
  });
}
