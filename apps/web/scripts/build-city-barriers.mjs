// Extracts the barrier labels the city maps need from data/barriers/ (repository root).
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

writeFileSync(
  new URL("../src/lib/city-barriers.json", import.meta.url),
  JSON.stringify({ dc: extract("dc"), seattle: extract("seattle") }, null, 2) + "\n",
);
