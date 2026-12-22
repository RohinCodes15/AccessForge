// Extracts the barriers the city maps need from data/barriers/ (repository root).
// Run from apps/web after that data changes:
// node scripts/build-city-barriers.mjs && npm run format
import { readFileSync, writeFileSync } from "node:fs";

// "CurbRamp" marks a ramp that exists and "Other" says nothing usable, so neither is a barrier.
const BARRIER_LABELS = ["NoCurbRamp", "Obstacle", "SurfaceProblem", "NoSidewalk"];

function extract(slug) {
  const file = new URL(`../../../data/barriers/${slug}_barriers.geojson`, import.meta.url);
  return JSON.parse(readFileSync(file, "utf8"))
    .features.filter(
      // correct === false: Project Sidewalk's own validators judged the label wrong.
      ({ properties }) =>
        BARRIER_LABELS.includes(properties.label_type) && properties.correct !== false,
    )
    .map(({ geometry, properties }) => ({
      id: properties.label_id,
      label: properties.label_type,
      lng: geometry.coordinates[0],
      lat: geometry.coordinates[1],
      severity: properties.severity,
      isAgreed: properties.correct === true,
      tags: properties.tags,
      area: properties.region_name,
      photographed: properties.image_capture_date,
      labeled: properties.time_created,
    }));
}

// Fremont has no labelled survey. Its barriers are read from OpenStreetMap tags by
// pipelines/barriers/osm_tags.py, for the whole city; the map shows the blocks around the pilot.
const PILOT_RADIUS_M = 620;
const METERS_PER_DEGREE = 111_320;

function extractFremont() {
  const read = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));
  const { barriers, retrieved_at: retrieved } = read("../../../data/barriers/fremont.json");
  const { center } = read("../public/city-models/fremont.json");
  const perLng = METERS_PER_DEGREE * Math.cos((center.lat * Math.PI) / 180);
  return barriers
    .filter(
      ({ lat, lon }) =>
        Math.hypot((lon - center.lng) * perLng, (lat - center.lat) * METERS_PER_DEGREE) <
        PILOT_RADIUS_M,
    )
    .map(({ osm_ref, barrier_type, reasons, lat, lon, tags }) => ({
      ref: osm_ref,
      type: barrier_type,
      reasons,
      lng: lon,
      lat,
      street: tags.name ?? null,
      retrieved,
    }));
}

writeFileSync(
  new URL("../src/lib/city-barriers.json", import.meta.url),
  JSON.stringify(
    { dc: extract("dc"), seattle: extract("seattle"), fremont: extractFremont() },
    null,
    2,
  ) + "\n",
);
