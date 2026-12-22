# Patch Notes — Week of 2026-12-21

Summary of changes implemented across the `week/` branches (`week/claude`, `week/codex`, `week/gemini`, and `week/gemini-app`). Only features present on those branches are listed below.

> All barrier estimates, dollar repair costs, and route/plan scores are **modeled/estimated** planning outputs, not official ADA inspections, contractor bids, or safe-route guarantees.

## Three-city picker and barrier maps (`week/claude`)
- **City pages (`/city/[slug]`)** for **Washington, DC (`dc`)**, **Seattle (`seattle`)**, and **Fremont (`fremont`)** (`[C2]`).
- **Interactive barrier maps with equivalent accessible lists** and per-barrier source badges (`SourceBadge`) (`[C3]`).
- **Map loading and label fixes**, including removing stray labels on the home repair route figure (`[C1]`).

## Real barrier data and barrier API (`week/gemini`, `week/gemini-app`)
- **DC and Seattle barrier datasets:** Project Sidewalk stats checks (`[A1]`) and GeoJSON barrier exports (`data/barriers/dc_barriers.geojson`, `data/barriers/seattle_barriers.geojson`) via `pipelines/barriers/import_barriers.py` (`[A2]`).
- **Fremont OSM fallback:** `pipelines/barriers/osm_tags.py` infers barriers from OpenStreetMap tags (`kerb=raised`, `highway=steps`, `sidewalk=no` / `sidewalk:both=no`, `wheelchair=no`, and rough surfaces), tagging each record `source: "osm_inferred"` with its OSM ID and saving 894 modeled barriers to `data/barriers/fremont.json` (`[A4]`).
- **Merged barrier API:** `GET /cities/{slug}/barriers` in `services/api/accessforge_api/barriers.py` serves merged barriers for `dc`, `seattle`, and `fremont` with `source`, `license`, `license_url`, and `attribution` metadata, plus filtering and pagination (`[A7]`).
- **Attribution documentation:** `docs/data/ATTRIBUTION.md` credits Project Sidewalk (CC0 1.0), Seattle SDOT Curb Ramps (PDDL 1.0), OpenStreetMap (ODbL 1.0), and DC DDOT ADA Curb Ramp (CC BY 4.0) (`[A7]`).

## Dollar repair cost estimates and map-based planner (`week/gemini-app`, `week/gemini`, `week/claude`)
- **Repair cost table and cost model:** Unit repair cost benchmarks with public provenance in `data/costs/repair_costs.json` (`[G1]`) and severity-based modeled cost estimation in `pipelines/barriers/cost_model.py` (`[A5]`).
- **Planner on map:** Dollar-budget controls and map visualization (`CityPlanner`, `PlanMap`) for comparing repair sets on city networks (`[C4]`).

## Multi-city networks, scalable planner, and real-street route analysis (`week/codex`)
- **Multi-city ingestion and datasets:** Automatic UTM zone selection from longitude (`[X1]`) and city dataset support (`city:dc`, `city:seattle`, `city:fremont`) in the API (`[X2]`).
- **Scalable planner:** Deadline-limited marginal-gain greedy solver for larger networks, with synthetic benchmarks documented in `docs/engine/SCALABLE_PLANNER_BENCHMARK.md` (`[X3]`; end-to-end PostGIS timings for real city databases remain unmeasured).
- **Real-street route analysis:** `services/api/accessforge_api/street_routes.py` snaps geographic start/end points (within 200 m) onto the active city network snapshot to compare before/after routes against the recommended repair plan (`[X4]`).

- **Equity weighting and dollar budgets:** Plans can favor repairs near priority services (`[X5]`), and the API prices repairs and takes budgets in modeled US dollars (`[X6]`).

## Photo reports (`week/gemini`, `week/claude`)
- **Upload API:** `POST /reports/photo` strips metadata; only reviewers can open a photo (`[A6]`).
- **Report form:** Phone camera, on-device resize, and an optional on-device type and severity suggestion that is often wrong (`[C6]`; measured in `apps/web/public/models/README.md`).

## Not in this week's branches
- **Arbitrary any-city picker:** City selection is currently limited to `dc`, `seattle`, and `fremont`.
