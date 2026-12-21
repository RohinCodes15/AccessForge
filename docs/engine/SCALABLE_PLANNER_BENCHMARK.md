# Scalable planner benchmark

The planner runs exhaustive search on instances with at most eight repairs and 100 edges. Larger instances use deadline-limited marginal gain per repair unit. If the deadline interrupts a candidate evaluation, greedy returns the best fully evaluated portfolio it has found. If baseline scoring itself times out, the refresh fails and the service keeps its previous snapshot, if available. Large plans report modeled accessibility and portfolio costs. They omit per-repair explanations and per-trip attribution that require additional solves.

## Synthetic measurements

Single warm-process run on the development Mac with CPython 3.13.15. Times are wall-clock seconds. The three-plan column times the API plan builder for budgets 0, half the listed budget, and the listed budget, including model and snapshot construction. It excludes database reads and HTTP serialization. Greedy and exhaustive timings use the same instance, budget, one modeled presence scenario, seed 1, and a five-second solver limit. The gap is exhaustive modeled gain minus greedy modeled gain.

| Instance | Nodes / edges / repairs | Budget | Greedy s | Exhaustive s | Greedy gain | Exhaustive gain | Gap | Three plans s |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Complementarity corridor | 3 / 2 / 2 | 20 | 0.0015 | 0.0013 | 0 | 10 | 10 | 0.007 |
| 4 × 3 grid | 12 / 17 / 8 | 2 | 0.0099 | 0.0536 | 46 | 46 | 0 | 0.185 |
| 30 × 30 grid | 900 / 1,740 / 100 | 2 | 5.002 | — | 78.5 | — | — | 10.204 |
| 60 × 60 grid | 3,600 / 7,080 / 250 | 2 | 5.002 | — | 0 | — | — | 10.629 |
| 100 × 100 grid | 10,000 / 19,800 / 500 | 2 | 5.006 | — | 0 | — | — | 11.348 |

To reproduce, use `complementarity_case()` and `generate_network(SyntheticConfig(width=w, height=h, barrier_count=n, cost_min=1, cost_max=1, threshold_m=min(w*25, 800)), seed=1)`. Time `greedy_with_deadline` and, on small instances, `solve` with method `exhaustive`. Time the three `build_plan` calls with the Fremont city dataset and a five-second solver limit per plan. A separate 100 × 100 stress run with a 2,500 m reach threshold timed out during baseline evaluation.

## Real-city acceptance

| Dataset | Real-network wall time | Under 20 s verified |
|---|---:|---|
| `city:dc` | Unmeasured | No |
| `city:seattle` | Unmeasured | No |
| `city:fremont` | Unmeasured | No |

No loaded city PostGIS databases were available in this checkout. To measure the end-to-end refresh, time `compute_snapshot(engine, dataset)` from the database read through construction of all three plans. Use a migrated database with that city's ingested network. The API uses `DATABASE_URL` for Fremont, `DC_DATABASE_URL` for DC, and `SEATTLE_DATABASE_URL` for Seattle.
