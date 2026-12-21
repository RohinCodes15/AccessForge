# Data Review: Barrier Importers & Cost Model

Date: 2026-12-21  
Branch: `week/gemini`  
Scope: `pipelines/barriers/`, `data/barriers/`, and `data/costs/repair_costs.json`.

All cost totals below are **modeled/estimated** planning figures, not engineering estimates, contractor bids, or ADA compliance determinations.

---

## 1. Wrong Numbers & Data-Quality Findings

### 1.1 Existing passable `CurbRamp` labels were priced as broken barriers (Fixed)
- **What we found:** Project Sidewalk's `/v3/api/rawLabels` endpoint returns positive infrastructure labels (`CurbRamp`) alongside barriers (`NoCurbRamp`, `Obstacle`, `SurfaceProblem`, `NoSidewalk`). In the imported snapshots, `CurbRamp` accounted for 123 of 163 features in DC (75.5%) and 103 of 122 features in Seattle (84.4%).
- `cost_model.py` previously mapped `CurbRamp` with `severity=None` to a full `curb_ramp` rebuild (`$4,436` typical / `$25,000` high) and `CurbRamp` with `severity=1` (passable) to `trip_hazard_fix` (`$99` typical), severely inflating modeled totals.
- **Fix:** `map_barrier_to_repair_type()` now returns `None` for `CurbRamp` with `severity=None` or `severity=1`. `estimate_feature_collection_costs()` skips non-barrier features and reports `skipped_non_barrier`.

### 1.2 Validator-rejected labels (`correct: false`) were imported and priced (Fixed)
- **What we found:** `data/barriers/seattle_barriers.geojson` contained 17 features explicitly marked `correct: false` by Project Sidewalk validators—including all 3 `NoCurbRamp` features in that bounding box. Pricing them added `$13,308` typical (`$75,000` high) for non-existent barriers.
- **Fix:** `import_barriers.py` now drops features with `correct is False` during normalization, and `cost_model.py` also guards against `correct is False` (reporting `skipped_rejected`).

### 1.3 Out-of-bounding-box points slipped through `rawLabels` (Fixed)
- **What we found:** Project Sidewalk's `bbox` filter returns labels on street edges intersecting the box, causing 3 DC features and 1 Seattle feature to fall outside their declared GeoJSON `bbox`.
- **Fix:** `import_barriers.py` now validates WGS84 `Point` coordinates and filters strictly to `config.bbox.contains(lng, lat)`.

### 1.4 Impact on modeled area totals (Before vs. After)

| Area | Features (before -> after) | Priced barriers (before -> after) | Modeled low USD | Modeled typical USD | Modeled high USD |
|---|---:|---:|---:|---:|---:|
| Washington, DC | 163 -> 160 | 163 -> 46 | `$39,386` -> `$20,868` | `$68,181` -> `$39,250` | `$324,462` -> `$206,156` |
| Seattle | 122 -> 104 | 122 -> 11 | `$25,454` -> `$1,110` | `$42,755` -> `$1,407` | `$194,179` -> `$2,331` |

### 1.5 Arithmetic & range check on `data/costs/repair_costs.json`
- `sidewalk_panel`: `25 sq ft × $10.00 = $250`, `25 × $16.68 = $417`, `25 × $28.42 = $710.50` (rounded to `$711`). Arithmetic checks out.
- `trip_hazard_fix`: `$123,515 / 1,431 = $86.31` (`$86`), `$220,301.46 / 2,216 = $99.41` (`$99`), `$20,553.91 / 127 = $161.84` (`$162`). Arithmetic checks out.
- `curb_ramp`: `low = $2,200`, `typical = $4,436` (`$4,435.84` rounded), `high = $25,000`. **Note (open):** The Sacramento source cites `$25,000–$50,000/ramp`, so `$25,000` is the lower end of that high-cost capital range rather than its upper bound. Kept at `$25,000` to remain conservative and match `data/costs/repair_costs.json` on `week/gemini-app`, but flagged here so callers do not treat `$25,000` as an absolute ceiling.

### 1.6 Barrier type vocabulary alignment (Fixed)
- **What we found:** `cost_model.py` only handled Project Sidewalk camelCase names (`NoCurbRamp`, `SurfaceProblem`, `Obstacle`, `NoSidewalk`), not the API's canonical `BarrierType` snake_case names (`missing_curb_ramp`, `surface_problem`, `obstruction`, `no_sidewalk`, `steep_slope`).
- **Fix:** Added `CANONICAL_BARRIER_ALIASES` in `cost_model.py` so both vocabularies map consistently.

---

## 2. Missing Sources Findings

### 2.1 Aggregated cost summaries dropped `low` and `high` tier sources (Fixed)
- **What we found:** `estimate_feature_collection_costs()` only collected `estimate.source_url` (the `typical` tier source) and discarded `estimate.additional_sources`, leaving `low_usd` and `high_usd` uncited in aggregated summaries. Additionally, `load_repair_costs()` did not validate that `low` and `high` tiers had non-empty names and URLs.
- **Fix:** `load_repair_costs()` now validates all `additional_sources` URLs and requires `low` and `high` tier coverage. `estimate_feature_collection_costs()` now outputs deduplicated `{tier, name, url}` entries covering `low`, `typical`, and `high`.

### 2.2 `overallStats` snapshots lacked source and license metadata (Fixed)
- **What we found:** `pipelines/barriers/data/dc_overall_stats.json` and `seattle_overall_stats.json` stored raw API payloads with no `source`, `source_url`, `license`, or `license_url` fields.
- **Fix:** `fetch_overall_stats.py` now writes `source`, `source_url`, `license` (`CC0-1.0`), and `license_url` into each saved snapshot, and both saved snapshots were updated.

---

## 3. License & Terms-of-Service Gaps

### 3.1 Project Sidewalk license verification (`CC0-1.0`)
- Project Sidewalk publishes its open accessibility label data under **CC0 1.0 Universal** (`https://creativecommons.org/publicdomain/zero/1.0/`) `[V]`, while noting that underlying streetscape imagery (Google Street View / Mapillary) is not included and remains governed by those providers' terms `[V]`.
- `data/barriers/*.geojson` retains `pano_id` and `pano_source` (`"gsv"`) reference IDs from Project Sidewalk's API without downloading or redistributing any Street View imagery. If strict decoupling from Google Street View identifiers is required later, `pano_id` can be added to `STRIPPED_PROPERTY_KEYS` in `import_barriers.py`.
- Project Sidewalk requests academic citation / product attribution as a courtesy even under CC0; keeping `"source": "Project Sidewalk (<City>)"` and `"source_url"` on every record satisfies that courtesy.

### 3.2 `data/costs/repair_costs.json` license metadata (Fixed)
- **What we found:** `data/costs/repair_costs.json` had no top-level `license` field documenting data rights for the compiled municipal unit-cost table.
- **Fix:** Added a top-level `license` note clarifying that the figures are public-record municipal unit-cost facts with linked agency sources.

### 3.3 Open item: Seattle SDOT curb ramp dataset
- No Seattle SDOT curb ramp importer has been added yet (awaiting the SDOT dataset URL/field notes); once added, its City of Seattle open-data license and 5-meter merge provenance (`source: "seattle_sdot"`) should be verified under the same checklist.
