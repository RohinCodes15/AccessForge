# AccessForge AI

AccessForge helps a community map pedestrian accessibility barriers, check them, and choose the **set** of sidewalk repairs that opens the most accessible routes within a budget.

> AccessForge outputs are planning estimates. They are **not** official accessibility inspections, ADA compliance determinations, or safe-route guarantees. AccessForge is an independent project with no partnership with, or endorsement from, the City of Fremont or any other organization.

## The problem

A route is usable only if every piece of it is. Repair lists that rank barriers one at a time cannot see that two repairs may only be worth funding together, so a limited budget can be spent on fixes that open no complete route. AccessForge scores repairs as a group, on the network they sit on, and explains each choice.

## Status (2026-12-21)

The table below reflects the `week/` branches (`week/claude`, `week/codex`, `week/gemini`, `week/gemini-app`), merged into `main`. The live site can be older; see [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md). See [docs/PATCH_NOTES.md](docs/PATCH_NOTES.md) for the weekly changelog.

| | |
|---|---|
| City picker and barrier maps for DC, Seattle, and Fremont (`/city/[slug]`) | Working for `dc`, `seattle`, and `fremont` with source badges and equivalent accessible lists (not an arbitrary any-city picker) |
| Real barrier data and merged barrier API (`GET /cities/{slug}/barriers`) | Working. Project Sidewalk exports for DC and Seattle, OSM tag-inferred fallback (`osm_inferred`, modeled/estimated) for Fremont, with `source` and `license` attribution on every record |
| Barrier reporting, reviewer sign-in, verify/reject, repair tracking with append-only audit log | Working. Stored in PostgreSQL/PostGIS; report text hidden from the public until a reviewer confirms it; statuses are reviewer records, not City records |
| Repair planner with dollar cost estimates and map view | Working. Modeled unit costs from `data/costs/repair_costs.json` and severity-based cost model; deadline-limited greedy solver scales beyond small exhaustive instances; real-city PostGIS refresh timings unmeasured |
| Real-street route analysis | Working. Snaps geographic points onto the active city network snapshot to compare routes before and after planned repairs |
| Pilot dashboard: counts by status and type, CSV, anonymous feedback form | Working |
| Multi-city network ingestion (OSM, Census, CDC PLACES) | Automatic UTM zone selection from longitude; supports `city:dc`, `city:seattle`, and `city:fremont` |
| Photo reports (`/report`) | Working. The browser and the server both strip location data; only reviewers can open a photo. An on-device model can suggest a type and severity and is often wrong ([measured results](apps/web/public/models/README.md)) |
| Equity weighting in the city planner | Working as a modeled option; can be switched off |
| Arbitrary any-city picker | Not built |
| Community participation and real-world outcomes | **None yet.** See [docs/DISCOVERY.md](docs/DISCOVERY.md) |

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
| `data/` | City barrier datasets (`data/barriers/`) and repair cost benchmarks (`data/costs/`) |
| `scripts/verify-deployment.sh` | Read-only smoke test of a running deployment |

## Documents

| For | Doc |
|---|---|
| Weekly changes | [docs/PATCH_NOTES.md](docs/PATCH_NOTES.md) |
| Data attribution and licenses | [docs/data/ATTRIBUTION.md](docs/data/ATTRIBUTION.md) |
| Residents, reviewers, planners | [docs/USER_GUIDE.md](docs/USER_GUIDE.md) |
| Running and deploying | [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) |
| Architecture | [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) |
| Optimization method and limits | [services/engine/README.md](services/engine/README.md), [docs/RESEARCH_HYPOTHESIS.md](docs/RESEARCH_HYPOTHESIS.md), [docs/engine/BENCHMARK_RESULTS.md](docs/engine/BENCHMARK_RESULTS.md) |
| Privacy, pilot method, retention | [docs/METHODOLOGY_AND_PRIVACY.md](docs/METHODOLOGY_AND_PRIVACY.md) |
| Accessibility statement | `/accessibility` in the running app |
| Pilot launch checklist, outreach email, press pitch, impact template | [docs/LAUNCH.md](docs/LAUNCH.md) |
| Demo script and outreach plan | [docs/DEMO.md](docs/DEMO.md) |
| Pilot area, data sources, field audit | [docs/PILOT_AREA.md](docs/PILOT_AREA.md), [docs/DATA_CATALOG.md](docs/DATA_CATALOG.md), [docs/AUDIT_PROTOCOL.md](docs/AUDIT_PROTOCOL.md) |
| Roadmap, conventions | [docs/ROADMAP.md](docs/ROADMAP.md), [AGENTS.md](AGENTS.md) |

## Checks

```sh
cd services/engine && uv run pytest
cd services/api && uv run pytest && uv run ruff check . && uv run mypy accessforge_api migrations
cd apps/web && npm run check && npm run build && npm run test:e2e
```

Set `TEST_DATABASE_URL` to include the real-PostGIS API tests; without it they skip.
