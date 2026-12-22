/** MapLibre, loaded on demand, so pages pay for it only once a map is actually shown. */
export async function loadMapLibre() {
  const maplibre = await import("maplibre-gl");
  // Bundling moves maplibre away from its worker file; point it at the copy the bundler emits.
  maplibre.setWorkerUrl(new URL("maplibre-gl/dist/maplibre-gl-worker.mjs", import.meta.url).href);
  return maplibre;
}
