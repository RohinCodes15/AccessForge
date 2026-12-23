# Running and deploying AccessForge

Status on 2026-12-22: the web app is live at `https://accessforge-zeta.vercel.app` (Vercel project `accessforge`), with the API at `https://accessforge-api.vercel.app` (project `accessforge-api`, Neon Postgres). The live web build is commit `3f6a06c` or later from `main`. The production section below is still a checklist, not a tested runbook.

### What works on the live site (checked in Chromium and WebKit on 2026-12-22, commit `3f6a06c`)

| Part | Washington, DC | Seattle | Fremont |
|---|---|---|---|
| City page (`/city/dc`, `/city/seattle`, `/city/fremont`) | Works | Works | Works |
| Barrier map | Works, 40 imported barriers | Works, 9 imported barriers | Works, 132 barriers read from OpenStreetMap tags |
| City planner (`/planner`) | Saved plans | Saved plans | Saved plans |
| Route on real streets (`/planner`, `/routes`) | Saved trips | Saved trips | Saved trips |

The six cities added on 2026-12-22 (Chicago, Columbus, Paterson, Pittsburgh, St. Louis and Teaneck) have a city page with Project Sidewalk barriers. Their routes come live from the API, which reads a small OpenStreetMap focus area from `data/networks` and the repairs chosen for each budget from `data/plans`.

**Which barriers a plan counts.** In every city: stairs and raised curbs tagged in OpenStreetMap, and the Project Sidewalk barriers on the city's map that are rated 3 or higher and lie within 15 m of a street (`services/api/accessforge_api/mapped_barriers.py`). Barriers without a rating are left out, which includes every missing sidewalk and Fremont's other map tags. Labels tagged construction or parked car are temporary and are left out. Prices follow the kind of barrier (`repair_pricing.py`): a curb ramp; panel replacement for a broken surface, or joint grinding for a height difference below severity 4; and for obstacles, moving a pole, moving a sign or small object, trimming a plant, or rebuilding 20 feet of sidewalk around anything else. Litter, trash cans and parked bikes or scooters are priced like a sign, although they may need no construction at all. Each price links to its source in the planner.

**After the barriers, a street network or the engine changes**, work the plans out again: `services/api/scripts/plan_bundled_cities.py` for the six new cities (a test fails until you do) and `services/api/scripts/export_saved_plans.py` for the other three.

- `scripts/verify-deployment.sh` passes. Every page fits a window 1440 and 390 pixels wide.
- `/barriers`, `/verify`, `/trips` and `/pilot` load and say that there is nothing to show yet: the live database holds no reports and no trips.
- `/report` was filled in but nothing was sent, so sending a report to the live database is not tested. Firefox and a real iPhone or Mac Safari are not tested either.
- The photo suggestion on `/report` runs in both browsers, but it is weak on ordinary photos: it gave no suggestion for four whole photos of damaged sidewalks, and called two close-ups of grass and roots a broken surface.

**Why city plans and routes are saved ones.** The API answers 503 for Washington, DC, Seattle and Fremont and logs `no city network loaded; plans unavailable`. The live database has no street network. Migrate it, then import each city with `pipelines/ingest` (see its README).

**Saved plans, since the `[R1-D]` build.** While the API answers 503 for a city, `/planner` and `/routes` show engine results saved in `apps/web/public/plans`, and the page says that they were worked out in advance, with their date. They cover budgets up to $10,000 and trips between the listed homes and places. Any other trip still needs the city database.

**Keep the engine out of the root `requirements.txt`.** `services/api/pyproject.toml` already brings it in. Listing it twice made every API build from `e973eff` on fail with `Requirements contain conflicting URLs for package accessforge-engine`.

### Deploying

- **Website:** push to `main`. The Vercel project `accessforge` has Root Directory `apps/web`. Do not run `vercel deploy` from inside `apps/web`, because Vercel would then look for `apps/web/apps/web`.
- **API:** push to `main`. The project `accessforge-api` builds from the repository root.

## 1. What you need

- Python 3.11+ and [uv](https://docs.astral.sh/uv/)
- Node.js 20+ and npm
- Docker (for PostgreSQL 16 + PostGIS 3)

## 2. Local setup

### Database

```sh
cd services/api
export POSTGRES_PASSWORD="$(openssl rand -hex 24)"
docker compose -f compose.test.yaml up -d --wait
# Apple Silicon: the postgis/postgis image has no arm64 build. Prefix the command with
# DOCKER_DEFAULT_PLATFORM=linux/amd64
```

The Compose file starts one disposable PostGIS server on `127.0.0.1:55432` with a database named `accessforge_test`. The integration tests use that database. **Use a separate database for the running app**, because migrating the test database's public schema makes the test fixtures skip their own migrations:

```sh
docker exec api-db-1 psql -U accessforge_test -d accessforge_test -c "CREATE DATABASE accessforge_dev"
docker exec api-db-1 psql -U accessforge_test -d accessforge_dev -c "CREATE EXTENSION IF NOT EXISTS postgis"
```

Data in this container lives in memory (`tmpfs`) and is lost when the container stops.

### API

```sh
cd services/api
uv sync --extra dev
export DATABASE_URL="postgresql+psycopg://accessforge_test:${POSTGRES_PASSWORD}@127.0.0.1:55432/accessforge_dev"
uv run alembic upgrade head
uv run uvicorn accessforge_api.main:create_app --factory --host 127.0.0.1 --port 8000 --no-proxy-headers
```

### Web

```sh
cd apps/web
npm install
cp .env.example .env.local   # API_BASE_URL defaults to http://127.0.0.1:8000
npm run dev                  # http://localhost:3000
```

Open the site at `http://localhost:3000`, not `http://127.0.0.1:3000`: the Next development server refuses its own scripts from an origin it was not started for, and the pages then never finish loading.

## 3. Environment variables

| Variable | Where | Required | Meaning |
|---|---|---|---|
| `DATABASE_URL` | API | yes | `postgresql+psycopg://user:password@host:port/database`. Startup fails without it. |
| `LOG_LEVEL` | API | no | `DEBUG`, `INFO` (default), `WARNING`, or `ERROR`. |
| `REVIEWER_KEYS` | API | no | Comma-separated `reviewer-uuid:sha256-hex-of-key` pairs. Empty means nobody can verify or reject reports. |
| `REVIEWER_COOKIE_SECURE` | API | no | Defaults to `true`. Set `false` only for local HTTP in a browser that drops `Secure` cookies on localhost (Safari). |
| `TRUSTED_PROXY_IPS` | API | no | Comma-separated IPs of the web server(s). Rate limits then use the rightmost `X-Forwarded-For` entry from those peers. **Set it only when an edge proxy that sets `X-Forwarded-For` sits in front of the web app**: Next.js passes a client-supplied `X-Forwarded-For` through unchanged, so without an edge proxy the header is spoofable. Empty (default) means every client behind the web app shares one limit. |
| `TEST_DATABASE_URL` | API tests | no | Enables the real-PostGIS tests. Must name a database ending in `_test`. |
| `API_BASE_URL` | Web (server only) | no | Origin of the API. Read when Next starts or builds. Never sent to the browser. |
| `FEEDBACK_EMAIL` | Web (server only) | no, but set it for any public deployment | Address shown on the pilot dashboard and on `/accessibility` for accessibility problems. Without it, the anonymous form is the only channel and nobody can get a reply. Read at build time. |

No secret belongs in the repository. `.env` files are ignored by git; only `.env.example` files with placeholders are committed.

## 4. Giving someone reviewer access

Each reviewer gets their own key, so the audit log records who decided what.

```sh
KEY="$(openssl rand -hex 32)"                  # give this to the reviewer, once, privately
REVIEWER_ID="$(uuidgen | tr A-Z a-z)"
DIGEST="$(printf '%s' "$KEY" | shasum -a 256 | cut -d' ' -f1)"
echo "${REVIEWER_ID}:${DIGEST}"                # add this to REVIEWER_KEYS and restart the API
```

The API stores and compares only the SHA-256 digest. To remove a reviewer, delete their pair and restart. Keep a private record of which person holds which reviewer UUID; the application does not store names.

Known limits of this scheme:

- There are no reviewer accounts, password resets, or roles beyond "reviewer". Adding or removing a reviewer needs a restart.
- A signed-in browser holds the key in an HTTP-only, `SameSite=Strict`, `Secure` cookie for eight hours. Signing out clears the cookie but does not invalidate the key.
- After ten failed sign-in attempts in a minute from one network peer, further attempts from that peer get `429`, including correct ones. Behind a shared proxy this lockout is shared by everyone. Put per-client rate limiting at the proxy before exposing reviewer sign-in publicly.

## 5. Migrations

```sh
cd services/api
uv run alembic upgrade head      # apply
uv run alembic current           # show the applied revision
```

Downgrades delete data (`0005` drops feedback, `0003` drops the review audit log, `0002` drops reports). Do not run them against real data without a backup.

Read feedback (there is deliberately no API route for it):

```sh
psql "$DATABASE_URL_FOR_PSQL" -c "SELECT created_at, topic, message FROM feedback ORDER BY created_at DESC LIMIT 50;"
```

## 6. Health checks and logs

- `GET /health/live` returns 200 when the API process is serving. It does not touch the database.
- `GET /health/ready` returns 200 only when PostgreSQL with PostGIS answers; otherwise 503.
- API logs are one JSON object per line and never include request bodies, SQL, credentials, or reporter addresses. Every response carries an `X-Request-ID` that also appears in the log line.
- Watch for: `/health/ready` failures, `database_unavailable` and `internal_error` log codes, and bursts of 401 or 429 on `/reviewer/session`.

There is no metrics endpoint, error tracker, or alerting configured.

**Verify a deployment.** The script is read-only and writes nothing:

```sh
scripts/verify-deployment.sh https://WEB_HOST                         # from anywhere
scripts/verify-deployment.sh https://WEB_HOST http://127.0.0.1:8000   # on the API host
```

It checks web → API → database, the pilot and synthetic labels, security headers, that feedback has no read route, that anonymous reads hide pending report text, and HSTS on HTTPS. Then by hand:

1. `uv run alembic current` prints `0009_merge_week_branches (head)`.
2. Send one feedback message from `/pilot`, confirm it with the SQL in §5, then delete that row.
3. On a fresh production database `/pilot` shows 0 reports. Never point production at a database used for demos or tests.

**Error monitoring:** none is built in. Minimum for a pilot: alert when the readiness check fails, and on any `internal_error` log line (both are visible to any log-based alerting your host offers).

### Map and reports stuck on "Loading" (investigated 2026-12-21)

**Cause.** Pages are prerendered, so the HTML itself contains "Loading map…" and "Loading reports…". Only JavaScript in the browser replaces that text. If the scripts do not run (JavaScript off, blocked scripts, or a tool that reads the raw HTML, such as `curl` or an AI page reader), both stay on "Loading" forever. This was reproduced on the live site by turning JavaScript off.

**A second cause, map only.** MapLibre reports "load" only after every basemap tile has settled, and the page had no time limit. Reproduced on the live site by stalling requests to `tiles.openfreemap.org`: the map stayed on "Loading map…" for as long as it was watched (27 seconds) while reports loaded.

**Not the cause.** On the same day the API answered `/health/ready` and `/reports` with 200, and the web proxy returned 200 for `/api/reports`, `/api/reports/summary`, `/api/network/streets`, and `/api/trips`. The database held 0 reports, so an empty list is the correct result. With JavaScript on, reports and the map loaded in Chromium and WebKit. The original visitor's browser was not available to inspect, so which of the two causes they hit is not confirmed.

**Fix, both in the web app.**

- Every page now says, when JavaScript is off, that maps and reports need it.
- The map and its barriers show as soon as the basemap style arrives. The map waits at most 20 seconds for the rest (`MAP_LOAD_TIMEOUT_MS` in `BarrierMap.tsx`). It then adds a missing-tiles notice, or shows the "could not be loaded" message if the basemap style never came. Report requests already stopped after 15 seconds.

**The fix has been live since 2026-12-21.** Earlier builds of the `accessforge` project failed because its Root Directory was the repository root while the app is in `apps/web`. It is now `apps/web`.

**To check it again:**

```sh
curl -s https://accessforge-zeta.vercel.app/barriers | grep -o 'Loading[^<]*'             # always present: prerendered text
curl -s 'https://accessforge-zeta.vercel.app/api/reports?page=1&limit=20'                 # expect JSON with "error":null
```

## 7. Demonstration data versus real data

- The **repair planner** and the **route page** show real streets for Fremont, Washington, DC and Seattle, with unverified barriers and modeled results. They come from the city database or, while it does not answer, from the saved plans (see the top of this page). The small demonstration networks beside them are generated by the engine and labeled as synthetic in the API response (`"synthetic": true`), on the page, and in exports.
- **Reports** are whatever people submit to the database the API is pointed at. A fresh database has none.
- The barrier page can show built-in **fictional sample barriers**, only when a visitor explicitly chooses "Fictional demo data". They are never mixed with submitted reports.

## 8. Production checklist (not yet done)

Each item is required before a public launch and none has been done:

1. Serve the web app and API over HTTPS. Keep the API private; the browser only talks to the web app, which proxies `/api/reports`, `/api/planning`, `/api/reviewer`, and `/api/feedback`. No CORS configuration is needed or present.
2. Put an edge proxy (the host's load balancer, Caddy, or nginx) in front of the web app that terminates TLS, sends `Strict-Transport-Security`, and sets `X-Forwarded-For`. Then set `TRUSTED_PROXY_IPS` to the web server's address so per-client limits work. Adding per-client rate limiting at the edge is still recommended.
3. Run the API with one worker, or move rate limiting out of process first.
4. Use separate database credentials for migrations and for the running API.
5. Set up database backups and decide how long reports are kept (see `docs/METHODOLOGY_AND_PRIVACY.md`).
6. Content-Security-Policy is set on every page from `apps/web/src/lib/security-headers.ts` (wired in `apps/web/next.config.ts`). Scripts and styles allow `'unsafe-inline'` because the pages are prerendered and cannot take per-request nonces; all other directives are same-origin, and `frame-ancestors 'none'` blocks framing. Verify the header on the deployed origin. Tighten to nonces if pages move to dynamic rendering.
7. Complete the manual screen-reader checks listed in `docs/METHODOLOGY_AND_PRIVACY.md`.
8. Have someone other than the author review the reviewer authentication code.

## 9. Backups and recovery

- Take a daily `pg_dump --format=custom` of the production database (or use the host's managed point-in-time recovery), and keep copies off the database host. Reports and the review audit log exist nowhere else.
- Test a restore before launch and then monthly: `createdb accessforge_restore && pg_restore -d accessforge_restore BACKUP.dump`, then point a local API at it and run `scripts/verify-deployment.sh`.
- The pilot network is reproducible: re-run `pipelines/ingest`. Reports, reviews, and feedback are not.

## 10. Rollback

- **Web or API code:** redeploy the previous build. Every migration so far only adds tables or allowed values, so older code runs against a newer schema.
- **Migrations:** do not downgrade a database with real data. Downgrades delete data (§5). Restore from a backup taken before the upgrade instead.
- After any rollback, run `scripts/verify-deployment.sh`.

## 11. Checks

```sh
cd services/engine && uv run pytest
cd services/api && uv run pytest && uv run ruff check . && uv run mypy accessforge_api migrations
cd apps/web && npm run check && npm run build && npm run test:e2e
```

Set `TEST_DATABASE_URL` (see `services/api/README.md`) to include the real-PostGIS tests; without it they are skipped, not passed.
