# OpenStreetMap planning extracts

These snapshots contain OpenStreetMap pedestrian geometry and linked destinations
downloaded on 2026-12-22. © OpenStreetMap contributors, ODbL 1.0.
Each JSON includes its source URL and attribution. The six expansion boxes
come from `data/cities/focus_areas.json` on `r3/data`. The DC, Seattle, and
Fremont snapshots cover small downtown areas. Coverage stops at the focus area.

To regenerate a snapshot, run `python -m accessforge_ingest.export_network`
in the ingestion environment with a city slug, `--bbox SOUTH WEST NORTH EAST`,
and `--output data/networks/SLUG.json`. Pass `--input` to use a saved OSM export.
The exporter keeps the largest connected component and links destinations
within 200 meters to its graph. Plans model demand with up to 24 sample
street vertices.
