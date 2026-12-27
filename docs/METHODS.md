# AccessForge AI — Methods, Sources, and Limits

AccessForge combines public accessibility datasets, OpenStreetMap fallbacks, municipal cost benchmarks, and aggregate Census statistics to model sidewalk repair priorities.

> **Important:** Every barrier inventory, any-city estimate, repair cost, equity score, and route plan produced by AccessForge is a **modeled planning estimate**. Outputs are **not** official ADA compliance determinations, engineering inspections, contractor bids, or safe-route guarantees. AccessForge uses aggregate public statistics only and stores no individual disability or health data.

---

## 1. Real-Data Cities

### Coverage and focus areas
AccessForge includes **eight US cities** backed by real crowdsourced barrier exports from [Project Sidewalk](https://projectsidewalk.org/)—**Washington, DC**, **Seattle**, **Chicago**, **St. Louis**, **Columbus**, **Paterson**, **Pittsburgh**, and **Teaneck**—alongside an OpenStreetMap tag-inferred fallback for **Fremont** (nine saved cities total).

- **Washington, DC (`dc`, 160 barriers)** and **Seattle, WA (`seattle`, 104 barriers)** use Project Sidewalk exports, with Seattle merged against the Seattle Department of Transportation (SDOT) Curb Ramps dataset and DC supporting supplemental District Department of Transportation (DDOT) ADA Curb Ramp records.
- **Six added Project Sidewalk cities** each cover a dense **2 km × 2 km focus box** chosen in the city's best-covered Project Sidewalk neighborhoods near clinics, schools, libraries, and transit, requiring at least 500 deduplicated barriers (Richmond, VA was swapped out for Teaneck, NJ because its best-covered box had 99 barriers):
  - **Chicago, IL (`chicago`, 671 barriers):** Little Italy / UIC, Illinois Medical District, Near West Side
  - **St. Louis, MO (`st-louis`, 781 barriers):** Central West End (Ward 10), Forest Park Southeast
  - **Columbus, OH (`columbus`, 1,954 barriers):** Downtown, Discovery District
  - **Paterson, NJ (`paterson`, 892 barriers):** Broadway & Main, Downtown Paterson, VanHouten & Carroll
  - **Pittsburgh, PA (`pittsburgh`, 745 barriers):** Shadyside, North Oakland
  - **Teaneck, NJ (`teaneck`, 2,656 barriers):** Teaneck High School, Andreas Park, Windsor Park

Every barrier returned by `GET /cities/{slug}/barriers` carries its `source`, `license`, `license_url`, and `attribution`.

### Repair pricing and network planning
- **Modeled US dollar costs:** Barriers are priced by type using verified public municipal unit-cost benchmarks in `data/costs/repair_costs.json` (low / typical / high tiers):
  - **ADA curb ramp:** \$2,200 / \$4,436 / \$25,000 per ramp (Louisiana DOTD 2023; City of San Diego 2022; City of Sacramento 2024)
  - **Sidewalk panel replacement (5 ft × 5 ft, 25 sq ft):** \$250 / \$417 / \$711 per panel (Village of Penn Yan, NY 2026; Town of Southington, CT FY 2026–2027; City of Brookings, SD Resolution 26-064)
  - **Trip hazard fix (precision saw-cut, 1/4 in–2.5 in offset):** \$86 / \$99 / \$162 per location (Lakeside Park, KY 2023; Sierra Madre, CA 2022; Brentwood, TN 2022)
  - **Utility pole relocation:** \$3,750 / \$6,375 / \$8,000 per location (Osceola County, FL 2021; City of Hapeville, GA 2012)
  - **Sign or small object relocation:** \$100 / \$170 per location (Osceola County, FL 2021)
  - **Vegetation trim:** \$100 / \$170 per location (Osceola County, FL 2021)
  - **Sidewalk rebuild around a fixed object (20 linear ft):** \$828 / \$1,408 per location (Osceola County, FL 2021)
- **Group optimization:** Instead of ranking barriers one by one, the planning engine evaluates candidate repair sets on a connected street graph—using exact search on small instances and a deadline-limited greedy solver on larger city networks—to maximize reachable everyday destinations within a dollar budget.

### Sources and licenses
| Source | Provider | Used for | License |
|---|---|---|---|
| **Project Sidewalk** | University of Washington Makeability Lab | Crowdsourced barrier labels across 8 cities | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| **Seattle SDOT Curb Ramps** (`SDOT.V_CURBRAMPS`) | City of Seattle Open Data | Official curb ramp inventory in Seattle (refreshed daily) | [PDDL 1.0](https://opendatacommons.org/licenses/pddl/) (City of Seattle no-warranty disclaimer applies) |
| **DC DDOT ADA Curb Ramp** | Open Data DC / DDOT | Supplemental curb ramp inventory in Washington, DC | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| **OpenStreetMap** | OpenStreetMap contributors | Pedestrian street networks and destinations | [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/) (`© OpenStreetMap contributors`) |
| **Municipal cost benchmarks** | Public DOT and city bid/plan documents | Planning-level unit repair costs (`data/costs/repair_costs.json`) | Public-record municipal data (see per-item source links) |

### Limits
- **Crowdsourced and imagery-dated:** Project Sidewalk labels are collected from street-level imagery (with AI-assisted validations) and can lag behind recent construction or repairs; they are not official ADA inspections.
- **Focus-box scope:** Each of the six added cities models a single 2 km × 2 km neighborhood box rather than the full municipality.
- **Benchmark pricing only:** Unit costs do not capture local prevailing-wage rules, mobilization minimums, drainage redesigns, or underground utility conflicts.

---

## 2. Any-City Estimates

### How it works
For US cities without a Project Sidewalk export or municipal barrier dataset, `GET /cities/estimate?city=<name>` generates an on-demand OpenStreetMap tag-inferred barrier estimate (the same pipeline used to build Fremont's saved fallback file, `data/barriers/fremont.json`, with 894 inferred barriers):

1. **Geocoding:** Queries OpenStreetMap Nominatim (`https://nominatim.openstreetmap.org/search`, `countrycodes=us`, 4-second timeout) and selects the first matching US settlement (`city`, `town`, `village`, `hamlet`, `municipality`, or `borough`).
2. **2 km × 2 km center box:** Constructs a square bounding box extending 1,000 meters north/south and longitude-adjusted 1,000 meters east/west from the geocoded city center.
3. **Tag extraction:** Queries the Overpass API (`https://overpass-api.de/api/interpreter`, 12-second timeout) and flags pedestrian elements carrying any of five barrier signals while excluding non-pedestrian highways (`motorway`, `trunk`, and links) and non-path features (`leisure`, `natural`, `landuse`, `sport`, `amenity`, `building`):
   - `kerb=raised`
   - `highway=steps`
   - `sidewalk=no` (or `sidewalk:both=no`)
   - `wheelchair=no`
   - Rough surface tags (`cobblestone`, `unhewn_cobblestone`, `sett`, `gravel`, `pebblestone`, `dirt`, `earth`, `mud`, `sand`, `grass`, `ground`, `unpaved`, `rock`, `woodchips`) or poor smoothness (`bad`, `very_bad`, `horrible`, `very_horrible`, `impassable`).
4. **Provenance and caching:** Every returned point is tagged `source: "osm_inferred"` with its original OSM element ID, and the response sets `estimate: true`. Results are cached in a process-local LRU/TTL cache (up to 128 cities, 1-hour TTL) with single-flight throttling (minimum 1 second between uncached upstream lookups; returns HTTP 429 with `Retry-After: 1` when busy, or HTTP 503 if upstream OSM services are unavailable).

### Sources and licenses
- **OpenStreetMap Nominatim** (geocoding) and **Overpass API** (element queries): [Open Database License (ODbL) 1.0](https://opendatacommons.org/licenses/odbl/1-0/), credited as `© OpenStreetMap contributors`. Contributor usernames and user IDs are never stored.

### Limits
- **Uneven volunteer mapping:** OpenStreetMap accessibility tagging varies dramatically by city. A low inferred barrier count often reflects sparse tagging rather than an accessible sidewalk network; cracked panels, steep cross-slopes, and missing detectable warnings are rarely tagged.
- **Fixed 2 km × 2 km downtown box:** The estimate only inspects a 2 km square around the geocoded city center and does not cover outlying neighborhoods.
- **US-only and rate-limited:** Lookups are restricted to US settlements and serialized to respect public Nominatim/Overpass usage limits.
- **Unverified in the field:** Inferred points are automated map-tag heuristics and must be field-checked before planning or construction decisions.

---

## 3. Modeled Equity Score

### How it works
The equity pipeline (`pipelines/equity/build_equity.py`, output to `data/equity/<slug>.json`) assigns each mapped barrier a modeled equity score in $[0, 1]$ combining neighborhood demographic need with proximity to essential destinations. Equity weighting is **optional** in the planner and can be toggled off to compare unweighted and equity-weighted repair sets.

1. **Census tract assignment:** Each barrier coordinate is matched to its containing 11-digit Census tract using ray-casting point-in-polygon against TIGERweb tract rings, falling back to the nearest tract interior centroid (Haversine distance) if a point falls on or outside a boundary.
2. **Tract need score ($[0, 1]$):** Computed from two aggregate US Census Bureau ACS 5-Year tract indicators:
   - **Income need** from median household income (`B19049_001E`):
     $$\text{income\_need} = \operatorname{clamp}_{[0,1]}\!\left(\frac{150{,}000 - \text{income}}{150{,}000 - 25{,}000}\right)$$
   - **Disability need** from tract disability share (`B18101_calc_numDE / B18101_001E`, or `B18101_calc_pctDE / 100` when population is zero):
     $$\text{disability\_need} = \operatorname{clamp}_{[0,1]}\!\left(\frac{\text{disability\_share} - 0.05}{0.30 - 0.05}\right)$$
   - If either indicator is missing or suppressed for a tract (for example, zero-household institutional or campus tracts), that component defaults to `0.5`. Tract need weights both equally:
     $$\text{tract\_need} = 0.50 \times \text{income\_need} + 0.50 \times \text{disability\_need}$$
3. **Clinic and transit proximity ($[0, 1]$):** Great-circle (Haversine) distance in meters from each barrier to the nearest healthcare clinic and nearest transit stop in the city's OpenStreetMap-derived network (`data/networks/<slug>.json`), converted via exponential decay (or `0.0` if no destination of that type is present):
   $$\text{clinic\_proximity} = \exp\!\left(-\frac{d_{\text{clinic}}}{800\text{ m}}\right), \qquad \text{transit\_proximity} = \exp\!\left(-\frac{d_{\text{transit}}}{400\text{ m}}\right)$$
4. **Combined barrier equity score ($[0, 1]$):**
   $$\text{equity\_score} = 0.50 \times \text{tract\_need} + 0.25 \times \text{clinic\_proximity} + 0.25 \times \text{transit\_proximity}$$

### Sources and licenses
| Source | Provider | Fields / Data | License |
|---|---|---|---|
| **TIGERweb Tracts** (`TIGERweb/Tracts_Blocks/MapServer/0`) | US Census Bureau | 11-digit tract `GEOID`, polygon rings, interior centroids | Public Domain (US Government work) |
| **ACS 5-Year Estimates** (`B19049`, `B18101` via ArcGIS Living Atlas tract layers) | US Census Bureau | Tract median household income (`B19049_001E`), total civilian noninstitutionalized population (`B18101_001E`), disability count/share (`B18101_calc_numDE`, `B18101_calc_pctDE`) | Public Domain (US Census Bureau) |
| **Clinics & transit stops** (`data/networks/<slug>.json`) | OpenStreetMap contributors | Healthcare clinic and transit stop coordinates | [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/) (`© OpenStreetMap contributors`) |

### Limits
- **Aggregate statistics and margins of error:** ACS 5-Year estimates are multi-year sample averages with non-trivial margins of error and cannot describe individual blocks or residents (ecological fallacy). Tracts with suppressed median income default to a neutral `0.5` income-need value.
- **Straight-line proximity:** Clinic and transit proximity uses straight-line Haversine distance rather than actual accessible walking distance, and inherits any missing clinics or transit stops in OpenStreetMap.
- **Heuristic weights and bounds:** The `50% / 25% / 25%` weights, \$25k–\$150k income scale, 5%–30% disability scale, and 800 m / 400 m decay distances are transparent defaults—not a locally calibrated or community-voted equity formula. Communities should review both weighted and unweighted plans before making funding decisions.
