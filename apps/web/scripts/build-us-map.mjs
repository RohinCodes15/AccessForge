// Draws the outline of the 48 states for the home page map, public/us-map.svg:
//   node scripts/build-us-map.mjs states-10m.json
// The file is https://cdn.jsdelivr.net/npm/us-atlas@3.0.1/states-10m.json, the US Census Bureau's
// cartographic boundaries as TopoJSON (public domain; packaging ISC). Rerun only to change it.
import { readFileSync, writeFileSync } from "node:fs";
import { US_MAP, usPoint } from "../src/lib/us-projection.ts";

/** Corners that move the line by less than this many map units are dropped. */
const TOLERANCE = 0.7;
const [WEST, SOUTH] = [-125, 24];
const EAST = -66;
const LAND = "#0b2836";
const BORDER = "#21495a";
const COAST = "#7199a6";

const { arcs, objects, transform } = JSON.parse(readFileSync(process.argv[2], "utf8"));

/** An arc's points as longitude and latitude; TopoJSON stores each as a step from the last. */
function decoded(arc) {
  let [x, y] = [0, 0];
  return arc.map(([dx, dy]) => {
    x += dx;
    y += dy;
    return [
      x * transform.scale[0] + transform.translate[0],
      y * transform.scale[1] + transform.translate[1],
    ];
  });
}

/** Douglas-Peucker: keeps only the points the line cannot do without. */
function simplified(points) {
  if (points.length < 3) return points;
  const [[ax, ay], [bx, by]] = [points[0], points.at(-1)];
  const length = Math.hypot(bx - ax, by - ay);
  const distances = points.map(([x, y]) =>
    length
      ? Math.abs((bx - ax) * (ay - y) - (ax - x) * (by - ay)) / length
      : Math.hypot(x - ax, y - ay),
  );
  const farthest = distances.indexOf(Math.max(...distances));
  if (distances[farthest] < TOLERANCE) return [points[0], points.at(-1)];
  return [
    ...simplified(points.slice(0, farthest + 1)).slice(0, -1),
    ...simplified(points.slice(farthest)),
  ];
}

const isLower48 = (points) => points.every(([lng, lat]) => lng > WEST && lng < EAST && lat > SOUTH);
const lines = arcs.map((arc) => {
  const points = decoded(arc);
  if (!isLower48(points)) return null;
  return simplified(points.map(([lng, lat]) => usPoint({ lng, lat })));
});
const path = (points) =>
  `M${points.map((point) => point.map((value) => value.toFixed(1)).join(" ")).join("L")}`;
const ringPoints = (ring) =>
  ring.flatMap((index) => (index < 0 ? lines[~index]?.toReversed() : lines[index]) ?? []);

const nation = objects.nation.geometries.flatMap(({ type, arcs: parts }) =>
  type === "Polygon" ? parts : parts.flat(),
);
const land = nation
  .filter((ring) => ring.every((index) => lines[index < 0 ? ~index : index]))
  .map((ring) => `${path(ringPoints(ring))}z`)
  .join("");
const coastal = new Set(nation.flat().map((index) => (index < 0 ? ~index : index)));
const borders = lines
  .filter((points, index) => points && !coastal.has(index))
  .map(path)
  .join("");
const svg =
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${US_MAP.width} ${US_MAP.height}" stroke-linejoin="round">` +
  `<path d="${land}" fill="${LAND}" stroke="${COAST}" stroke-width="1.5"/>` +
  `<path d="${borders}" fill="none" stroke="${BORDER}" stroke-width="1.2"/></svg>\n`;
writeFileSync(new URL("../public/us-map.svg", import.meta.url), svg);
console.log(`${(svg.length / 1024).toFixed(1)} KB`);
