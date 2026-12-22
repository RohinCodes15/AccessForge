// Extracts the barrier labels the city maps need from data/barriers/ (repository root).
// Run from apps/web after that data changes:
// node scripts/build-city-barriers.mjs && npm run format
import { readFileSync, writeFileSync } from "node:fs";

const DIRECT_LABELS = new Set(["NoCurbRamp", "Obstacle", "SurfaceProblem", "NoSidewalk"]);
const CURB_RAMP_MIN_SEVERITY = 3;

function isBarrierFeature({ properties }) {
  if (properties.correct === false) return false;
  if (DIRECT_LABELS.has(properties.label_type)) return true;
  return (
    properties.label_type === "CurbRamp" &&
    typeof properties.severity === "number" &&
    properties.severity >= CURB_RAMP_MIN_SEVERITY
  );
}

function extract(slug) {
  const file = new URL(`../../../data/barriers/${slug}_barriers.geojson`, import.meta.url);
  return JSON.parse(readFileSync(file, "utf8"))
    .features.filter(isBarrierFeature)
    .map(({ geometry, properties }) => ({
      id: properties.label_id,
      label: properties.label_type,
      lng: geometry.coordinates[0],
      lat: geometry.coordinates[1],
      severity: properties.severity,
      isAgreed: properties.correct === true,
      tags: properties.tags ?? [],
      area: properties.region_name ?? slug,
      photographed: properties.image_capture_date ?? "",
      labeled: properties.date ?? properties.time_created ?? "",
    }));
}

writeFileSync(
  new URL("../src/lib/city-barriers.json", import.meta.url),
  JSON.stringify({ dc: extract("dc"), seattle: extract("seattle") }) + "\n",
);
