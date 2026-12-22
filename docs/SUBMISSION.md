# AccessForge AI — Project Submission Draft

> All barrier estimates, dollar repair costs, and route or plan scores are **modeled/estimated** planning outputs. They are not official ADA inspections, contractor bids, or safe-route guarantees. AccessForge AI is an independent project with no partnership with, or endorsement from, any city or agency.

## Project Description (~200 words)

AccessForge AI is an open-source accessibility planning platform that helps communities and local planners map pedestrian barriers and choose which sidewalk repairs to fund first within a dollar budget. Most municipal repair lists rank barriers one at a time, which misses a basic property of street networks: a route is only usable when every barrier along it is fixed. Fixing one curb ramp while leaving a second barrier a block away can spend limited funds without opening a complete accessible trip.

AccessForge models sidewalks and crossings as a connected pedestrian network and evaluates repairs as a group. Users can switch between three supported cities—Washington, DC, Seattle, and Fremont—explore barrier maps paired with accessible lists and per-barrier source badges, and inspect modeled repair plans with dollar-budget controls. Real-street route analysis snaps geographic start and end points onto the active city network snapshot to compare routes before and after planned repairs.

Behind the scenes, AccessForge merges public barrier data—Project Sidewalk exports for DC and Seattle, plus an OpenStreetMap tag-inferred fallback for Fremont—through a unified `/cities/{slug}/barriers` API with explicit source and license metadata on every record. All outputs are transparently labeled as modeled planning estimates rather than official ADA compliance inspections.

## The Problem

A pedestrian route is only as accessible as its worst impassable segment. When cities prioritize repairs one barrier at a time, a tight budget can fund isolated fixes that fail to unlock any complete, continuous path to everyday destinations. At the same time, accessibility data is fragmented: some cities have crowdsourced Project Sidewalk labels or municipal curb-ramp inventories, while others have no dedicated barrier dataset at all.

## How It Works

1. **Multi-city barrier ingestion and fallback:** For Washington, DC and Seattle, `pipelines/barriers/import_barriers.py` imports Project Sidewalk GeoJSON barrier exports. For cities without a dedicated barrier dataset, such as Fremont, `pipelines/barriers/osm_tags.py` infers candidate barriers from OpenStreetMap tags (`kerb=raised`, `highway=steps`, `sidewalk=no` / `sidewalk:both=no`, `wheelchair=no`, and rough surfaces) and marks every record `source: "osm_inferred"` with its OSM ID.
2. **Unified barrier API with provenance:** `GET /cities/{slug}/barriers` merges city barrier datasets for `dc`, `seattle`, and `fremont`, attaching `source`, `license`, `license_url`, and `attribution` to every record, with filtering and pagination.
3. **Modeled dollar repair costs:** `data/costs/repair_costs.json` and `pipelines/barriers/cost_model.py` map barrier types and severities to modeled unit repair cost benchmarks with public provenance.
4. **Network-level planning and route analysis:** Multi-city ingestion selects UTM zones automatically from longitude (`city:dc`, `city:seattle`, `city:fremont`). A deadline-limited marginal-gain greedy solver scales repair planning beyond small exhaustive instances, while `street_routes.py` snaps geographic start and end points (within 200 m) onto the active city network snapshot to compare before-and-after wheelchair routes.
5. **Accessible web interface:** Every map in the Next.js web app has an equivalent keyboard-accessible list, per-barrier source badges, and dollar-budget controls on the map-based planner.

## What's New This Week

Features implemented across the `week/` branches (see `docs/PATCH_NOTES.md`):

- **Three-city picker and barrier maps (`/city/[slug]`):** Dedicated city pages for Washington, DC (`dc`), Seattle (`seattle`), and Fremont (`fremont`) with interactive barrier maps, equivalent accessible lists, source badges (`SourceBadge`), and map loading/label fixes.
- **Real barrier data and merged barrier API:** Project Sidewalk stats checks and GeoJSON exports for DC and Seattle, 894 `osm_inferred` fallback barriers for Fremont (`data/barriers/fremont.json`), `GET /cities/{slug}/barriers` with source and license metadata, and `docs/data/ATTRIBUTION.md`.
- **Dollar repair cost estimates and map-based planner:** Public repair cost table (`data/costs/repair_costs.json`), severity-based cost model (`pipelines/barriers/cost_model.py`), and dollar-budget planner controls on the map (`CityPlanner`, `PlanMap`).
- **Multi-city networks, scalable planner, and real-street route analysis:** Longitude-based UTM projection, `city:dc` / `city:seattle` / `city:fremont` datasets, deadline-limited greedy solver with synthetic benchmarks (`docs/engine/SCALABLE_PLANNER_BENCHMARK.md`), and `street_routes.py` geographic point snapping (within 200 m).

*Note: Arbitrary any-city selection beyond `dc`, `seattle`, and `fremont`, and equity-targeted weighting, are not built yet.*

## Data Credits

Full license terms and caveats live in `docs/data/ATTRIBUTION.md`:

- **Project Sidewalk** — University of Washington Makeability Lab (`dc`, `seattle` crowdsourced barrier labels and validations). Licensed under **CC0 1.0 Universal** (`https://creativecommons.org/publicdomain/zero/1.0/`).
- **Seattle Department of Transportation (SDOT)** — Curb Ramps (`SDOT.V_CURBRAMPS`, City of Seattle Open Data). Public access under **Open Data Commons PDDL 1.0** (`https://opendatacommons.org/licenses/pddl/`), subject to the City of Seattle's no-warranty disclaimer.
- **OpenStreetMap** — Street network geometry, destinations, and `osm_inferred` fallback barriers for `fremont`. Licensed under **ODbL 1.0** (`https://opendatacommons.org/licenses/odbl/1-0/`). Credit: **© OpenStreetMap contributors**.
- **District Department of Transportation (DDOT)** — ADA Curb Ramp (Open Data DC, supplemental `dc` inventory). Licensed under **CC BY 4.0** (`https://creativecommons.org/licenses/by/4.0/`).

## 2-Minute Demo Video Script

**Total runtime:** ~2:00 (~275 spoken words at a calm pace)

### 0:00–0:20 — Opening & The Problem
- **Visual:** AccessForge home screen, then click into the city picker.
- **Narration:** "A sidewalk is only accessible if the whole route works. When cities rank repairs one barrier at a time, they can spend their budget fixing a curb ramp while another barrier a block away still blocks the trip. AccessForge AI models sidewalks as a connected network so planners can fund the set of repairs that opens the most complete routes."

### 0:20–0:45 — City Picker (`/city/[slug]`)
- **Visual:** Open the city picker and switch between **Washington, DC**, **Seattle**, and **Fremont**.
- **Narration:** "This week we expanded AccessForge across three cities: Washington, DC, Seattle, and Fremont. Each city gets its own page with real public barrier data. DC and Seattle load Project Sidewalk barrier exports, while Fremont uses our new OpenStreetMap tag-inferred fallback—flagging raised kerbs, steps, missing sidewalks, rough surfaces, and `wheelchair=no` tags when no municipal dataset exists."

### 0:45–1:15 — Barrier Map, Source Badges & Accessible List
- **Visual:** Pan across the Seattle or Fremont barrier map, click a barrier pin to show its source badge, then scroll the paired accessible list.
- **Narration:** "On the barrier map, every point carries a source badge and license attribution from our merged `/cities/{slug}/barriers` API—crediting Project Sidewalk under CC0, Seattle SDOT, and OpenStreetMap contributors under ODbL. And for accessibility, every map is paired with a keyboard-navigable list so users never have to rely on a visual map alone. All OSM-inferred barriers are clearly labeled as modeled estimates, not field inspections."

### 1:15–1:40 — Map-Based Planner & Dollar Budget Slider
- **Visual:** Open `/planner`, select a city, and drag the dollar budget slider to watch the selected repair set update on `PlanMap`.
- **Narration:** "Next, we open the map-based repair planner. Instead of abstract repair units, the budget slider now uses modeled dollar cost estimates built from public unit-cost benchmarks and barrier severity. As we adjust the dollar budget, the planner selects a coordinated group of repairs on the map using our deadline-limited greedy solver, designed to scale beyond small test grids."

### 1:40–2:00 — Real-Street Route Analysis & Wrap-Up
- **Visual:** Pick start and end points on the planner map to trigger real-street route analysis, highlighting the before-and-after route comparison.
- **Narration:** "Finally, real-street route analysis snaps geographic start and end points onto the active city network snapshot to compare wheelchair routes before and after the planned repairs—showing exactly which trips unlock under that budget. AccessForge AI turns fragmented public data into transparent, modeled repair plans."
