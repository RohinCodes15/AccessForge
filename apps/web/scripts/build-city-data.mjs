// Finds every city in data/ (repository root) and writes what the site needs to know about it.
// Run from apps/web after that data changes, then the two scripts that draw the cities:
//   node scripts/build-city-data.mjs && node scripts/build-city-models.mjs && node scripts/build-city-plans.mjs
// A city is any file in data/barriers/: chicago.json becomes /city/chicago. Its citywide numbers
// come from data/cities/stats.json. Pass another data folder as the first argument if needed.
// Writes src/lib/city-index.json, src/lib/city-points.json and src/lib/city-barriers/<slug>.json, because the website is
// deployed from apps/web alone and cannot read data/ there.
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const DATA = process.argv[2]
  ? pathToFileURL(`${resolve(process.argv[2])}/`)
  : new URL("../../../data/", import.meta.url);
const LIB = new URL("../src/lib/", import.meta.url);
const PUBLIC = new URL("../public/", import.meta.url);
const OUTPUT = new URL("city-barriers/", LIB);

// "CurbRamp" marks a ramp that exists, however poor, and "Other" says nothing usable, so neither
// is a barrier here.
const BARRIER_LABELS = ["NoCurbRamp", "Obstacle", "SurfaceProblem", "NoSidewalk"];
/** Where demo-places.json spells a city's key differently from its address on the site. */
const PLACE_KEYS = { dc: "washington_dc" };
/** How far the home page's picture of a city reaches (RADIUS_M in build-city-models.mjs). */
const PICTURE_RADIUS_M = 620;
const METERS_PER_DEGREE = 111_320;
const COORDINATE_DIGITS = 6;
/** Of a city without a card on the first screen, the 3D picture marks this many barriers. */
const MARKS = 40;
const MARK_RADIUS_M = 450;

const read = (url) => JSON.parse(readFileSync(url, "utf8"));
const rounded = (value) => Number(value.toFixed(COORDINATE_DIGITS));
const mean = (values) => rounded(values.reduce((sum, value) => sum + value, 0) / values.length);

function fromProjectSidewalk({ features }) {
  return features
    .filter(
      // correct === false: Project Sidewalk's own validators judged the label wrong.
      ({ properties }) =>
        BARRIER_LABELS.includes(properties.label_type) && properties.correct !== false,
    )
    .map(({ geometry, properties }) => ({
      id: properties.label_id,
      label: properties.label_type,
      lng: rounded(geometry.coordinates[0]),
      lat: rounded(geometry.coordinates[1]),
      severity: properties.severity,
      isAgreed: properties.correct === true,
      tags: properties.tags,
      area: properties.region_name,
      photographed: properties.image_capture_date,
      labeled: properties.time_created ?? properties.date,
    }));
}

/** Barriers read from OpenStreetMap cover a whole city; the map shows the area its plan covers. */
function fromOpenStreetMap(slug, { barriers, retrieved_at: retrieved }) {
  const plan = new URL(`plans/${slug}.json`, PUBLIC);
  const nodes = existsSync(plan) ? read(plan).network.nodes : [];
  const [lngs, lats] = [nodes.map((node) => node[2]), nodes.map((node) => node[3])];
  const isPlanned = ({ lat, lon }) =>
    !nodes.length ||
    (lon >= Math.min(...lngs) &&
      lon <= Math.max(...lngs) &&
      lat >= Math.min(...lats) &&
      lat <= Math.max(...lats));
  return barriers.filter(isPlanned).map(({ osm_ref, barrier_type, reasons, lat, lon, tags }) => ({
    ref: osm_ref,
    type: barrier_type,
    reasons,
    lng: lon,
    lat,
    street: tags.name ?? null,
    retrieved,
  }));
}

/** Citywide numbers, or nothing for a city Project Sidewalk does not cover. */
function citywide(stats) {
  if (!stats) return {};
  const { labels, km_mapped: mapped, km_explorable: explorable } = stats;
  const count = BARRIER_LABELS.reduce((sum, label) => sum + labels[label].count, 0);
  if (!(explorable > 0) || !Number.isFinite(mapped) || !Number.isFinite(labels.count + count)) {
    throw new Error(`Unusable numbers for ${stats.city} in data/cities/stats.json`);
  }
  return {
    citywide: {
      labels: labels.count,
      barriers: count,
      // Never rounded up to 100%: that would say all of the city is mapped.
      mappedPercent: Math.min(
        mapped < explorable ? 99 : 100,
        Math.round((mapped / explorable) * 100),
      ),
      retrieved: stats.retrieved_at,
    },
  };
}

/** The barriers the home page draws: all in a planned city's picture, a spread of the others' middle. */
function marks({ slug, hasPlan, center: middle }, rows) {
  const model = new URL(`city-models/${slug}.json`, PUBLIC);
  const center = hasPlan && existsSync(model) ? read(model).center : middle;
  const radius = hasPlan ? PICTURE_RADIUS_M : MARK_RADIUS_M;
  const perLng = METERS_PER_DEGREE * Math.cos((center.lat * Math.PI) / 180);
  const near = rows.filter(
    ({ lng, lat }) =>
      Math.hypot((lng - center.lng) * perLng, (lat - center.lat) * METERS_PER_DEGREE) < radius,
  );
  const every = Math.ceil(near.length / MARKS);
  const shown = hasPlan ? near : near.filter((_, index) => index % every === 0);
  return shown.map(({ lng, lat }) => [Number(lng.toFixed(5)), Number(lat.toFixed(5))]);
}

const statsFile = new URL("cities/stats.json", DATA);
const stats = existsSync(statsFile) ? read(statsFile).cities : {};
const places = read(new URL("demo-places.json", LIB)).cities;

const listed = Object.values(places).map(({ city: name }) => name);
const rank = (name) => (listed.includes(name) ? listed.indexOf(name) : listed.length);

/** Modeled equity scores (pipelines/equity) by the id each source gives a barrier. */
function withEquity(slug, rows) {
  const file = new URL(`equity/${slug}.json`, DATA);
  if (!existsSync(file)) return rows;
  const prefix = `ps-${slug}-`;
  const scores = new Map(
    read(file).barriers.map(({ id, equity_score: score }) => [
      String(id).replace(prefix, ""),
      score,
    ]),
  );
  return rows.map((row) => {
    const equity = scores.get(String(row.ref ?? row.id));
    return equity === undefined ? row : { ...row, equity };
  });
}

function city(file) {
  const slug = file.replace(/(_barriers)?\.(geo)?json$/, "");
  const data = read(new URL(`barriers/${file}`, DATA));
  const isProjectSidewalk = Array.isArray(data.features);
  const rows = withEquity(
    slug,
    isProjectSidewalk ? fromProjectSidewalk(data) : fromOpenStreetMap(slug, data),
  );
  const name = places[PLACE_KEYS[slug] ?? slug]?.city ?? stats[slug]?.name;
  if (!name) throw new Error(`No name for ${slug}: add it to data/cities/stats.json`);
  if (!rows.length) throw new Error(`No usable barriers in data/barriers/${file}`);
  return {
    rows,
    entry: {
      slug,
      name,
      source: isProjectSidewalk ? "project_sidewalk" : "open_map_data",
      center: { lng: mean(rows.map(({ lng }) => lng)), lat: mean(rows.map(({ lat }) => lat)) },
      barrierCount: rows.length,
      hasPlan: existsSync(new URL(`plans/${slug}.json`, PUBLIC)),
      ...citywide(stats[slug]),
    },
  };
}

const cities = readdirSync(new URL("barriers/", DATA))
  .filter((file) => /\.(geo)?json$/.test(file))
  .map(city)
  // The cities with listed places come first, in that file's order, then the others by name.
  .toSorted(
    ({ entry: a }, { entry: b }) => rank(a.name) - rank(b.name) || a.name.localeCompare(b.name),
  );

rmSync(OUTPUT, { recursive: true, force: true });
mkdirSync(OUTPUT, { recursive: true });
for (const { rows, entry } of cities) {
  // One barrier to a line: small, and a change still reads well in a diff.
  const lines = rows.map((row) => JSON.stringify(row)).join(",\n");
  writeFileSync(new URL(`${entry.slug}.json`, OUTPUT), `[\n${lines}\n]\n`);
  console.log(
    entry.slug,
    `${rows.length} barriers`,
    JSON.stringify(entry.citywide ?? "no citywide numbers"),
  );
}
writeFileSync(
  new URL("city-index.json", LIB),
  `${JSON.stringify(
    cities.map(({ entry }) => entry),
    null,
    2,
  )}\n`,
);
writeFileSync(
  new URL("city-points.json", LIB),
  `{\n${cities
    .map(({ entry, rows }) => `"${entry.slug}": ${JSON.stringify(marks(entry, rows))}`)
    .join(",\n")}\n}\n`,
);

// The one-page reports (pipelines/reports) are built into data/, which is not deployed.
const REPORTS = new URL("reports/", PUBLIC);
rmSync(REPORTS, { recursive: true, force: true });
mkdirSync(REPORTS, { recursive: true });
for (const { entry } of cities) {
  for (const file of [`${entry.slug}.pdf`, `${entry.slug}.html`]) {
    const report = new URL(`reports/${file}`, DATA);
    if (existsSync(report)) copyFileSync(report, new URL(file, REPORTS));
  }
}
