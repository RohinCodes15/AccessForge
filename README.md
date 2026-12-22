# AccessForge AI

**AccessForge AI helps communities and planners choose the *set* of sidewalk repairs that opens the most accessible routes within a dollar budget.**

Live preview: [accessforge-zeta.vercel.app](https://accessforge-zeta.vercel.app)

> AccessForge outputs are **modeled/estimated** planning outputs. They are **not** official accessibility inspections, ADA compliance determinations, contractor bids, or safe-route guarantees. AccessForge is an independent project with no partnership with, or endorsement from, any city or agency.

## The problem

A pedestrian route is usable only if every segment along it is passable. Most municipal repair lists rank sidewalk barriers one at a time—by complaint count, severity, or age—without modeling how barriers interact on a street network. Under a tight budget, fixing one missing curb ramp while leaving a second barrier a block away can spend public funds without opening a single complete accessible trip.

## How the planner works

1. **Map barriers on a connected street network:** AccessForge loads pedestrian street geometry alongside real public barrier data—Project Sidewalk exports for Washington, DC and Seattle, plus an OpenStreetMap tag-inferred fallback for Fremont—and attaches source and license attribution to every barrier.
2. **Estimate repair costs in modeled US dollars:** Barrier types and severities are mapped to modeled unit repair costs derived from public cost benchmarks, so budgets are expressed in dollars rather than abstract units.
3. **Optimize repairs as a group:** Instead of scoring barriers independently, the optimization engine (`accessforge_engine`) evaluates candidate *combinations* of repairs on the network to maximize newly reachable destinations within budget. Small networks use exact exhaustive search; larger city networks use a deadline-limited marginal-gain greedy solver, with an optional equity weighting mode that prioritizes access to essential services.
4. **Verify before-and-after trips on real streets:** Route analysis snaps geographic start and end points onto the active city network snapshot to compare wheelchair routes before and after the recommended repair set—showing which real trips unlock. Every map in the web app is paired with a keyboard-accessible list.

## Current status (2026-12-21)

| Capability | Status |
|---|---|
| City-first home page & city barrier maps (`dc`, `seattle`, `fremont`) | Working with source badges and equivalent accessible lists |
| Real barrier data & merged barrier API (`GET /cities/{slug}/barriers`) | Working (Project Sidewalk for DC/Seattle, `osm_inferred` fallback for Fremont) |
| Map-based repair planner with modeled dollar budgets & equity weighting | Working locally; live site currently runs on the example corridor until live city networks are imported |
| Real-street before/after route analysis | Working locally; requires loaded city street network in PostGIS |
| Community reporting, privacy-stripped photo upload, reviewer audit log | Working (EXIF stripped on browser and server; only reviewers can view photos; experimental on-device classifier is often wrong) |
| Arbitrary any-city picker | Not built yet (limited to Washington, DC, Seattle, and Fremont) |
| Real-world city deployments or measured community outcomes | None yet |

See [docs/PATCH_NOTES.md](docs/PATCH_NOTES.md) for user-facing release notes and [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) for live deployment status.

## Data credits

- **Project Sidewalk** (University of Washington Makeability Lab) — CC0 1.0
- **Seattle Department of Transportation (SDOT)** Curb Ramps — Open Data Commons PDDL 1.0 (City of Seattle Open Data)
- **OpenStreetMap** — ODbL 1.0 (`© OpenStreetMap contributors`)
- **District Department of Transportation (DDOT)** ADA Curb Ramp — CC BY 4.0

Full attribution, URLs, and disclaimers: [docs/data/ATTRIBUTION.md](docs/data/ATTRIBUTION.md).

## Quick start

Full setup instructions: [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

```sh
cd services/api && uv sync --extra dev && uv run alembic upgrade head && uv run uvicorn accessforge_api.main:create_app --factory --port 8000
cd apps/web && npm install && npm run dev   # http://localhost:3000
```

## Key documents

| For | Document |
|---|---|
| 2-minute judge demo script | [docs/DEMO_SCRIPT.md](docs/DEMO_SCRIPT.md) |
| User-facing release notes | [docs/PATCH_NOTES.md](docs/PATCH_NOTES.md) |
| Data attribution and licenses | [docs/data/ATTRIBUTION.md](docs/data/ATTRIBUTION.md) |
| Architecture and engine contract | [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) |
| Benchmarks and solver limits | [docs/engine/BENCHMARK_RESULTS.md](docs/engine/BENCHMARK_RESULTS.md), [docs/engine/SCALABLE_PLANNER_BENCHMARK.md](docs/engine/SCALABLE_PLANNER_BENCHMARK.md) |
| Running and deploying | [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) |
| Privacy, methodology, and user guide | [docs/METHODOLOGY_AND_PRIVACY.md](docs/METHODOLOGY_AND_PRIVACY.md), [docs/USER_GUIDE.md](docs/USER_GUIDE.md) |

## Verification checks

```sh
cd services/engine && uv run pytest
cd services/api && uv run pytest && uv run ruff check . && uv run mypy accessforge_api migrations
cd apps/web && npm run check && npm run build && npm run test:e2e
```

Set `TEST_DATABASE_URL` to run real-PostGIS API integration tests; without it, they skip cleanly.
