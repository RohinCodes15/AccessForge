// Builds the small 3D models of each city in src/lib/city-index.json, shown behind the home page headline:
//   node scripts/build-city-models.mjs
// Real building outlines, heights and streets from OpenStreetMap (ODbL), through OpenFreeMap's
// vector tiles. Written to public/city-models/<slug>.json in whole decimetres around a middle
// point, so a city is a few tens of kilobytes. Rerun only to refresh the map data.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { VectorTile } from "@mapbox/vector-tile";
import { PbfReader } from "pbf";

const TILEJSON_URL = "https://tiles.openfreemap.org/planet";
const ZOOM = 14;
const TILES_ACROSS = 2 ** ZOOM;
const DECIMETRES = 10;
const METRES_PER_DEGREE = 111_320;
/** Buildings and streets further out than this are fog. */
const RADIUS_M = 620;
const MIN_AREA_M2 = 40;
const DEFAULT_HEIGHT_M = 5;
const STREETS = { motorway: 3, trunk: 3, primary: 3, secondary: 2, tertiary: 2, minor: 1 };

const read = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url)));
const { cities } = read("../src/lib/demo-places.json");
const mean = (values) => values.reduce((sum, value) => sum + value, 0) / values.length;
const station = cities.fremont.places.find(({ category }) => category === "transit_station");
const CENTERS = {
  ...Object.fromEntries(
    read("../src/lib/city-index.json").map(({ slug, center }) => [slug, center]),
  ),
  // Fremont's barriers are cut to the blocks around this model, so it stands around the station.
  fremont: { lng: station.longitude, lat: station.latitude },
};
/** Name cities to draw only those: node scripts/build-city-models.mjs chicago teaneck */
const wanted = process.argv.slice(2);

const column = (lng) => ((lng + 180) / 360) * TILES_ACROSS;
const row = (lat) =>
  ((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2) * TILES_ACROSS;

/** Signed area; positive when the ring runs one way, negative the other. */
const area = (ring) =>
  ring.reduce((sum, [x, y], index) => {
    const [nextX, nextY] = ring[(index + 1) % ring.length];
    return sum + (x * nextY - nextX * y) / 2;
  }, 0);

/** Drops points that sit on the straight line between their neighbours. */
function simplified(ring, tolerance) {
  return ring.filter((point, index) => {
    const [ax, ay] = ring[(index - 1 + ring.length) % ring.length];
    const [bx, by] = ring[(index + 1) % ring.length];
    const length = Math.hypot(bx - ax, by - ay);
    if (length < tolerance) return true;
    return Math.abs((bx - ax) * (ay - point[1]) - (ax - point[0]) * (by - ay)) / length > tolerance;
  });
}

async function model(slug, center, template) {
  const reachLng = RADIUS_M / (METRES_PER_DEGREE * Math.cos((center.lat * Math.PI) / 180));
  const reachLat = RADIUS_M / METRES_PER_DEGREE;
  const xs = [column(center.lng - reachLng), column(center.lng + reachLng)].map(Math.floor);
  const ys = [row(center.lat + reachLat), row(center.lat - reachLat)].map(Math.floor);
  const local = ([lng, lat]) => [
    (lng - center.lng) * METRES_PER_DEGREE * Math.cos((center.lat * Math.PI) / 180),
    (lat - center.lat) * METRES_PER_DEGREE,
  ];
  const whole = (points) =>
    points.flatMap(([x, y]) => [x, y].map((v) => Math.round(v * DECIMETRES)));
  const buildings = [];
  const streets = [];
  const seen = new Set();
  for (let x = xs[0]; x <= xs[1]; x += 1) {
    for (let y = ys[0]; y <= ys[1]; y += 1) {
      const url = template.replace("{z}", ZOOM).replace("{x}", x).replace("{y}", y);
      const response = await fetch(url);
      if (!response.ok) throw new Error(`${url} answered ${response.status}`);
      const { layers } = new VectorTile(
        new PbfReader(new Uint8Array(await response.arrayBuffer())),
      );
      const features = (name) =>
        Array.from({ length: layers[name]?.length ?? 0 }, (_, index) =>
          layers[name].feature(index),
        );
      for (const feature of features("building")) {
        const { geometry } = feature.toGeoJSON(x, y, ZOOM);
        const polygons =
          geometry.type === "Polygon" ? [geometry.coordinates] : geometry.coordinates;
        for (const [outer] of polygons) {
          let ring = simplified(outer.slice(0, -1).map(local), 0.6);
          if (ring.length < 3 || Math.abs(area(ring)) < MIN_AREA_M2) continue;
          const [cx, cy] = [mean(ring.map(([px]) => px)), mean(ring.map(([, py]) => py))];
          if (Math.hypot(cx, cy) > RADIUS_M) continue;
          const key = `${Math.round(cx)},${Math.round(cy)}`;
          if (seen.has(key)) continue;
          seen.add(key);
          if (area(ring) < 0) ring = ring.reverse();
          const height = feature.properties.render_height || DEFAULT_HEIGHT_M;
          const base = feature.properties.render_min_height || 0;
          buildings.push([Math.round(height), Math.round(base), ...whole(ring)]);
        }
      }
      for (const feature of features("transportation")) {
        const width = STREETS[feature.properties.class];
        if (!width || feature.properties.brunnel === "tunnel") continue;
        const { geometry } = feature.toGeoJSON(x, y, ZOOM);
        const lines =
          geometry.type === "LineString" ? [geometry.coordinates] : geometry.coordinates;
        for (const line of lines) {
          const points = line.map(local).filter(([px, py]) => Math.hypot(px, py) < RADIUS_M * 1.25);
          if (points.length > 1) streets.push([width, ...whole(points)]);
        }
      }
    }
  }
  return { slug, center, radius: RADIUS_M, buildings, streets };
}

const { tiles } = await (await fetch(TILEJSON_URL)).json();
const folder = new URL("../public/city-models/", import.meta.url);
mkdirSync(folder, { recursive: true });
for (const [slug, center] of Object.entries(CENTERS)) {
  if (wanted.length && !wanted.includes(slug)) continue;
  const city = await model(slug, center, tiles[0]);
  const text = JSON.stringify(city);
  writeFileSync(new URL(`${slug}.json`, folder), text);
  const heights = city.buildings.map(([height]) => height).sort((a, b) => a - b);
  console.log(
    slug,
    `${city.buildings.length} buildings, ${city.streets.length} streets, ${Math.round(text.length / 1024)} KB,`,
    `middle height ${heights[heights.length >> 1]} m, tallest ${heights.at(-1)} m`,
  );
}
