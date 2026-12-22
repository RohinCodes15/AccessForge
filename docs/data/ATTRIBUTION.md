# Data Attribution and Licenses

AccessForge combines public municipal datasets, crowdsourced accessibility labels, and OpenStreetMap data to map pedestrian barriers across supported cities (`dc`, `seattle`, and `fremont`). Every barrier returned by `GET /cities/{slug}/barriers` carries its `source`, `license`, `license_url`, and `attribution`.

Evidence tags follow `docs/COMPETITOR_ANALYSIS.md`: `[V]` verified directly from the primary source, `[S]` secondary source.

## Sources

### 1. Project Sidewalk (CC0 1.0)
- **Provider:** University of Washington Makeability Lab (`https://sidewalk-sea.cs.washington.edu/`, `https://sidewalk-dc.cs.washington.edu/`)
- **Used for:** Crowdsourced sidewalk accessibility barrier labels and validations in Washington, DC (`dc`) and Seattle, WA (`seattle`).
- **License:** Creative Commons Zero v1.0 Universal (CC0 1.0 Public Domain Dedication), `https://creativecommons.org/publicdomain/zero/1.0/` `[V: Project Sidewalk API documentation]`.
- **Attribution:** Although CC0 1.0 does not legally require attribution, AccessForge credits **Project Sidewalk (University of Washington Makeability Lab)** wherever its labels appear.
- **Caveats:** Labels are crowdsourced from street-level imagery (with AI-assisted validations) and are not official municipal ADA inspections.

### 2. Seattle Department of Transportation (SDOT)
- **Provider:** City of Seattle / Seattle Department of Transportation (`SDOT.V_CURBRAMPS`)
- **Dataset:** Curb Ramps (`https://data.seattle.gov/dataset/Curb-Ramps/wraq-yxwb`) `[V]`
- **Used for:** Official curb ramp inventory merged with Project Sidewalk barrier labels in Seattle (`seattle`).
- **License and terms:** Public access; City of Seattle GIS datasets are published under the Open Data Commons Public Domain Dedication and License (PDDL 1.0), `https://opendatacommons.org/licenses/pddl/` `[S: SDOT GIS Datasets overview]`, subject to the City of Seattle's disclaimer `[V]`:
  > "The City of Seattle makes no representation or warranty as to its accuracy, and in particular, its accuracy as to labeling, dimensions, contours, property boundaries, or placement or location of any map feature thereof."
- **Refresh schedule:** Daily `[V]`.
- **Attribution:** **Seattle Department of Transportation (SDOT), City of Seattle Open Data**.

### 3. OpenStreetMap (ODbL 1.0)
- **Provider:** OpenStreetMap contributors (`https://www.openstreetmap.org/copyright`) `[V]`
- **Used for:**
  - Pedestrian street network geometry and destinations (`pipelines/ingest/`).
  - Tag-inferred barrier fallback (`source: "osm_inferred"`) for cities without an official barrier dataset, including Fremont, CA (`fremont`), flagging `kerb=raised`, `highway=steps`, `sidewalk=no` / `sidewalk:both=no`, `wheelchair=no`, and rough surface tags via Overpass API (`pipelines/barriers/osm_tags.py`).
- **License:** Open Database License (ODbL) 1.0, `https://opendatacommons.org/licenses/odbl/1-0/` `[V]`.
- **Required credit:** **© OpenStreetMap contributors**.
- **Obligations and caveats:**
  - **Share-alike:** Any publicly distributed database derived from OpenStreetMap must be offered under ODbL 1.0, and maps, API responses, and exports that include OSM data must display `© OpenStreetMap contributors`.
  - **Privacy:** OSM contributor usernames and user IDs are not stored in AccessForge outputs.
  - **Modeled/estimated status:** `osm_inferred` records are modeled/estimated from volunteer map tags and are not field-verified or official ADA compliance determinations.

### 4. District Department of Transportation (DDOT) — Washington, DC (CC BY 4.0)
- **Provider:** District Department of Transportation (DDOT), Open Data DC
- **Dataset:** ADA Curb Ramp (`https://catalog.data.gov/dataset/ada-curb-ramp`, 2016 ADA Inventory of Barriers Transition Plan) `[V]`
- **Used for:** Supplemental municipal curb ramp inventory when merged for Washington, DC (`dc`).
- **License:** Creative Commons Attribution 4.0 International (CC BY 4.0), `https://creativecommons.org/licenses/by/4.0/` `[V]`.
- **Attribution:** **District Department of Transportation (DDOT), Open Data DC**.

## Summary Table

| `source` | Provider | Cities | License | Required / Displayed Credit |
|---|---|---|---|---|
| `project_sidewalk` | UW Makeability Lab | `dc`, `seattle` | CC0 1.0 | Project Sidewalk (University of Washington Makeability Lab) |
| `seattle_sdot` | Seattle Dept. of Transportation | `seattle` | PDDL 1.0 (City of Seattle Open Data) | Seattle Department of Transportation (SDOT), City of Seattle Open Data |
| `osm_inferred` | OpenStreetMap | `fremont` (fallback) | ODbL 1.0 | © OpenStreetMap contributors |
| `dc_ddot` | District Dept. of Transportation | `dc` (supplemental) | CC BY 4.0 | District Department of Transportation (DDOT), Open Data DC |
