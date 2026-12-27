# AccessForge AI

AccessForge helps communities map sidewalk accessibility barriers and choose the **set** of repairs that opens the most complete accessible routes within a budget.

> AccessForge outputs are modeled planning estimates. They are **not** official accessibility inspections, ADA compliance determinations, contractor bids, or safe-route guarantees. AccessForge is an independent project with no partnership with, or endorsement from, any city or organization.

## The problem

A sidewalk route is usable only if every block and corner along it is passable. Traditional repair lists rank barriers one at a time, so a tight budget can fund isolated fixes while another broken ramp or damaged slab one block away still blocks the trip. AccessForge evaluates repairs as a group on a real street network and explains why each chosen set opens more complete trips.

## How the planner works

1. **Map real barriers with provenance:** Eight cities load real crowdsourced barrier exports from Project Sidewalk (**Washington, DC**, **Seattle**, **Chicago**, **St. Louis**, **Columbus**, **Paterson**, **Pittsburgh**, and **Teaneck**), alongside Seattle SDOT curb ramp open data and an OpenStreetMap tag-inferred fallback for **Fremont** (nine cities total in the picker). Every barrier carries its source and license, and every map is paired with a keyboard-accessible list.
2. **Estimate repair costs in modeled US dollars:** Each barrier is priced using public unit-cost benchmarks and severity multipliers so planners can explore trade-offs with a dollar budget slider rather than abstract points.
3. **Optimize repairs as a connected set:** On small networks the engine solves for the exact best combination; on larger real-city networks a deadline-limited greedy solver selects the set of repairs that unlocks the most reachable everyday destinations together, with optional equity weighting to prioritize routes near essential services.
4. **Verify before-and-after routes:** Route analysis snaps start and end points onto the active city street network to compare wheelchair routes before and after the planned repair set.

For real-world context on why cities like Chicago, St. Louis, and Columbus face urgent sidewalk and curb-ramp trade-offs, see [docs/CITY_STORIES.md](docs/CITY_STORIES.md).

## Status (2026-12-26)

The table below reflects `main` as of the end of the Checkpoint week (starting point `6eeb2f6`; see [docs/SUBMISSION.md](docs/SUBMISSION.md)). The live site can lag behind; see [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) and [docs/PATCH_NOTES.md](docs/PATCH_NOTES.md).

| Capability | Status |
|---|---|
| City picker and barrier maps (`/city/[slug]`) | Working for eight real-data Project Sidewalk cities (`dc`, `seattle`, `chicago`, `st-louis`, `columbus`, `paterson`, `pittsburgh`, `teaneck`) plus `fremont` via OpenStreetMap fallback, with source badges and paired accessible lists |
| Real barrier data and merged barrier API (`GET /cities/{slug}/barriers`) | Working. Project Sidewalk exports (CC0 1.0) for eight cities, Seattle SDOT curb ramps, and OSM tag-inferred fallback (`osm_inferred`, modeled/estimated) for Fremont, with `source` and `license` on every record |
| Repair planner with modeled US dollar costs and map view | Working. Modeled unit costs from `data/costs/repair_costs.json` and severity-based cost model; real-city plans up to $10,000 are worked out in advance with the engine; a deadline-limited greedy solver covers databases with a loaded network; optional equity weighting |
| Real-street route analysis | Working. Snaps geographic points onto the active city network snapshot to compare routes before and after planned repairs |
| Barrier reporting, reviewer sign-in, verify/reject, repair tracking | Working. Stored in PostgreSQL/PostGIS with append-only audit log; photo EXIF stripped on browser and server; statuses are reviewer records, not City records; experimental on-device photo suggestion ([measured results](apps/web/public/models/README.md)) |
| Pilot dashboard: counts by status and type, CSV export, anonymous feedback | Working |
| Multi-city network ingestion (OSM, Census, CDC PLACES) | Automatic UTM zone selection from longitude across supported cities |
| Any US city | Working as an estimate: the home search builds a rough map from OpenStreetMap tags on a page marked Estimate |
| City partnerships and measured real-world outcomes | **None yet.** See [docs/DISCOVERY.md](docs/DISCOVERY.md) |

## Quick start

Full instructions: [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) §2.

```sh
cd services/api && uv sync --extra dev && uv run alembic upgrade head && uv run uvicorn accessforge_api.main:create_app --factory --port 8000
cd apps/web && npm install && npm run dev   # http://localhost:3000
```

## Layout

| Path | What |
|---|---|
| `apps/web` | Next.js + TypeScript web app (MapLibre map, every map has a matching list) |
| `services/api` | FastAPI, SQLAlchemy, Alembic migrations, PostGIS, merged city barriers and street routing APIs |
| `services/engine` | `accessforge_engine`: graph model, access metric, optimizers (pure Python, NetworkX) |
| `pipelines/ingest` | City network ingestion (OSM, Census, CDC PLACES) |
| `pipelines/barriers` | Barrier importers, OSM tag-inferred fallback (`osm_tags.py`), and modeled repair cost estimator |
| `data/` | City barrier datasets (`data/barriers/`), focus areas (`data/cities/`), and repair cost benchmarks (`data/costs/`) |
| `scripts/verify-deployment.sh` | Read-only smoke test of a running deployment |

## Documents

| For | Doc |
|---|---|
| Real-world city context (Chicago, St. Louis, Columbus) | [docs/CITY_STORIES.md](docs/CITY_STORIES.md) |
| User-facing release notes | [docs/PATCH_NOTES.md](docs/PATCH_NOTES.md) |
| 2-minute demo script | [docs/DEMO_SCRIPT.md](docs/DEMO_SCRIPT.md) |
| Data attribution and licenses | [docs/data/ATTRIBUTION.md](docs/data/ATTRIBUTION.md) |
| Residents, reviewers, planners | [docs/USER_GUIDE.md](docs/USER_GUIDE.md) |
| Running and deploying | [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) |
| Architecture | [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) |
| Optimization method and limits | [services/engine/README.md](services/engine/README.md), [docs/RESEARCH_HYPOTHESIS.md](docs/RESEARCH_HYPOTHESIS.md), [docs/engine/BENCHMARK_RESULTS.md](docs/engine/BENCHMARK_RESULTS.md) |
| Privacy, pilot method, retention | [docs/METHODOLOGY_AND_PRIVACY.md](docs/METHODOLOGY_AND_PRIVACY.md) |
| Accessibility statement | `/accessibility` in the running app |
| Pilot launch checklist, outreach email, press pitch, impact template | [docs/LAUNCH.md](docs/LAUNCH.md) |
| Extended demo and outreach plan | [docs/DEMO.md](docs/DEMO.md) |
| Pilot area, data sources, field audit | [docs/PILOT_AREA.md](docs/PILOT_AREA.md), [docs/DATA_CATALOG.md](docs/DATA_CATALOG.md), [docs/AUDIT_PROTOCOL.md](docs/AUDIT_PROTOCOL.md) |
| Roadmap, conventions | [docs/ROADMAP.md](docs/ROADMAP.md), [AGENTS.md](AGENTS.md) |

## Checks

```sh
cd services/engine && uv run pytest
cd services/api && uv run pytest && uv run ruff check . && uv run mypy accessforge_api migrations
cd apps/web && npm run check && npm run build && npm run test:e2e
```

Set `TEST_DATABASE_URL` to include the real-PostGIS API tests; without it they skip.
