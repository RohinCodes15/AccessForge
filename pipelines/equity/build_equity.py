"""Build Census ACS tract income/disability data and modeled barrier equity scores."""

from __future__ import annotations

import argparse
import json
import math
import re
import time
from collections.abc import Iterable, Mapping, Sequence
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path
from typing import Any
from urllib.error import HTTPError
from urllib.parse import urlencode
from urllib.request import Request, urlopen

SCHEMA_VERSION = "1.0.0"
USER_AGENT = "AccessForge-AI/0.4 (Census ACS equity pipeline)"
TIMEOUT_SECONDS = 45.0
TRACT_BATCH_SIZE = 25
MISSING_GEOID_RE = re.compile(r"14000US(\d{11})")
RATE_LIMIT_SLEEP_SECONDS = 2.5
MAX_RETRIES_429 = 5
EARTH_RADIUS_METERS = 6_371_008.8

TIGERWEB_TRACTS_URL = (
    "https://tigerweb.geo.census.gov/arcgis/rest/services/TIGERweb/Tracts_Blocks/MapServer/0/query"
)
ACS_INCOME_URL = (
    "https://services.arcgis.com/P3ePLMYs2RVChkJx/ArcGIS/rest/services/"
    "ACS_Median_Income_by_Race_and_Age_Selp_Emp_Boundaries/FeatureServer/2/query"
)
ACS_DISABILITY_URL = (
    "https://services.arcgis.com/P3ePLMYs2RVChkJx/ArcGIS/rest/services/"
    "ACS_Disability_Status_View_Boundaries/FeatureServer/2/query"
)
ACS_RELEASE_LABEL = "US Census Bureau ACS 5-Year (Living Atlas tract boundaries)"
MEDIAN_INCOME_FIELD = "B19049_001E"
TOTAL_POP_FIELD = "B18101_001E"
DISABILITY_NUM_FIELD = "B18101_calc_numDE"
DISABILITY_PCT_FIELD = "B18101_calc_pctDE"

# Modeled tract need normalization bounds and component weights.
INCOME_LOW_USD = 25_000.0
INCOME_HIGH_USD = 150_000.0
DISABILITY_LOW_SHARE = 0.05
DISABILITY_HIGH_SHARE = 0.30
MISSING_METRIC_FALLBACK = 0.5
WEIGHT_INCOME = 0.50
WEIGHT_DISABILITY = 0.50

# Modeled barrier equity weights and exponential proximity decay scales (meters).
WEIGHT_TRACT_NEED = 0.50
WEIGHT_CLINIC_PROXIMITY = 0.25
WEIGHT_TRANSIT_PROXIMITY = 0.25
CLINIC_DECAY_METERS = 800.0
TRANSIT_DECAY_METERS = 400.0

REPO_ROOT = Path(__file__).resolve().parents[2]
DEFAULT_BARRIERS_DIR = REPO_ROOT / "data" / "barriers"
DEFAULT_NETWORKS_DIR = REPO_ROOT / "data" / "networks"
DEFAULT_OUTPUT_DIR = REPO_ROOT / "data" / "equity"

ALL_CITY_SLUGS: tuple[str, ...] = (
    "chicago",
    "columbus",
    "dc",
    "fremont",
    "paterson",
    "pittsburgh",
    "seattle",
    "st-louis",
    "teaneck",
)


@dataclass(frozen=True)
class TractGeometry:
    """Census tract polygon rings and interior centroid."""

    geoid: str
    name: str
    intpt_lat: float
    intpt_lon: float
    rings: tuple[tuple[tuple[float, float], ...], ...]


@dataclass(frozen=True)
class TractEquity:
    """Aggregate Census ACS 5-year income, disability share, and modeled tract need."""

    geoid: str
    name: str
    median_household_income_usd: float | None
    population: int
    disability_count: int
    disability_share: float | None
    need_score: float

    def to_dict(self) -> dict[str, Any]:
        return {
            "geoid": self.geoid,
            "name": self.name,
            "median_household_income_usd": self.median_household_income_usd,
            "population": self.population,
            "disability_count": self.disability_count,
            "disability_share": self.disability_share,
            "need_score": self.need_score,
        }


@dataclass(frozen=True)
class BarrierPoint:
    """Minimal barrier point loaded from data/barriers/."""

    id: str
    lat: float
    lon: float


@dataclass(frozen=True)
class BarrierEquity:
    """Modeled equity score for a single barrier."""

    id: str
    tract_geoid: str | None
    tract_need: float
    nearest_clinic_m: float | None
    nearest_transit_m: float | None
    equity_score: float

    def to_dict(self) -> dict[str, Any]:
        return {
            "id": self.id,
            "tract_geoid": self.tract_geoid,
            "tract_need": self.tract_need,
            "nearest_clinic_m": self.nearest_clinic_m,
            "nearest_transit_m": self.nearest_transit_m,
            "equity_score": self.equity_score,
        }


def _clamp01(value: float) -> float:
    return max(0.0, min(1.0, value))


def haversine_meters(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """Great-circle distance in meters between two WGS84 coordinates."""
    p1 = math.radians(lat1)
    p2 = math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lon2 - lon1)
    a = math.sin(dp / 2.0) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2.0) ** 2
    return 2.0 * EARTH_RADIUS_METERS * math.asin(math.sqrt(min(1.0, a)))


def compute_tract_need(
    median_income_usd: float | None,
    disability_share: float | None,
) -> float:
    """Compute modeled tract need in [0, 1] from lower income and higher disability share."""
    if median_income_usd is None or median_income_usd <= 0:
        income_need = MISSING_METRIC_FALLBACK
    else:
        income_need = _clamp01(
            (INCOME_HIGH_USD - median_income_usd) / (INCOME_HIGH_USD - INCOME_LOW_USD)
        )

    if disability_share is None or disability_share < 0:
        disability_need = MISSING_METRIC_FALLBACK
    else:
        disability_need = _clamp01(
            (disability_share - DISABILITY_LOW_SHARE)
            / (DISABILITY_HIGH_SHARE - DISABILITY_LOW_SHARE)
        )

    return round(WEIGHT_INCOME * income_need + WEIGHT_DISABILITY * disability_need, 4)


def compute_barrier_equity_score(
    tract_need: float,
    nearest_clinic_m: float | None,
    nearest_transit_m: float | None,
) -> float:
    """Compute modeled barrier equity score in [0, 1] from tract need and proximity."""
    clinic_prox = (
        math.exp(-max(0.0, nearest_clinic_m) / CLINIC_DECAY_METERS)
        if nearest_clinic_m is not None
        else 0.0
    )
    transit_prox = (
        math.exp(-max(0.0, nearest_transit_m) / TRANSIT_DECAY_METERS)
        if nearest_transit_m is not None
        else 0.0
    )
    raw = (
        WEIGHT_TRACT_NEED * _clamp01(tract_need)
        + WEIGHT_CLINIC_PROXIMITY * clinic_prox
        + WEIGHT_TRANSIT_PROXIMITY * transit_prox
    )
    return round(_clamp01(raw), 4)


def point_in_ring(lon: float, lat: float, ring: Sequence[tuple[float, float]]) -> bool:
    """Ray-casting point-in-polygon check for a single (lon, lat) ring."""
    inside = False
    n = len(ring)
    if n < 3:
        return False
    j = n - 1
    for i in range(n):
        xi, yi = ring[i]
        xj, yj = ring[j]
        intersects = ((yi > lat) != (yj > lat)) and (
            lon < (xj - xi) * (lat - yi) / ((yj - yi) or 1e-12) + xi
        )
        if intersects:
            inside = not inside
        j = i
    return inside


def assign_tract_geoid(
    lat: float,
    lon: float,
    tracts: Sequence[TractGeometry],
) -> str | None:
    """Return containing tract GEOID via point-in-polygon, or nearest tract centroid."""
    if not tracts:
        return None
    for tract in tracts:
        if any(point_in_ring(lon, lat, ring) for ring in tract.rings):
            return tract.geoid
    nearest = min(
        tracts,
        key=lambda t: haversine_meters(lat, lon, t.intpt_lat, t.intpt_lon),
    )
    return nearest.geoid


def parse_acs_tract_data(
    income_rows: Iterable[Mapping[str, Any]],
    disability_rows: Iterable[Mapping[str, Any]],
    tracts: Sequence[TractGeometry],
) -> tuple[str, dict[str, TractEquity]]:
    """Combine ACS median household income (B19049) and disability (B18101) tract rows."""
    income_by_geoid: dict[str, Mapping[str, Any]] = {
        str(row["GEOID"]): row for row in income_rows if row.get("GEOID")
    }
    dis_by_geoid: dict[str, Mapping[str, Any]] = {
        str(row["GEOID"]): row for row in disability_rows if row.get("GEOID")
    }
    results: dict[str, TractEquity] = {}

    for tract in tracts:
        inc_row = income_by_geoid.get(tract.geoid, {})
        raw_inc = inc_row.get(MEDIAN_INCOME_FIELD)
        income = float(raw_inc) if isinstance(raw_inc, (int, float)) and raw_inc > 0 else None

        dis_row = dis_by_geoid.get(tract.geoid, {})
        raw_pop = dis_row.get(TOTAL_POP_FIELD)
        population = int(round(raw_pop)) if isinstance(raw_pop, (int, float)) and raw_pop >= 0 else 0
        raw_dis = dis_row.get(DISABILITY_NUM_FIELD)
        dis_count = int(round(raw_dis)) if isinstance(raw_dis, (int, float)) and raw_dis >= 0 else 0

        if population > 0:
            dis_share: float | None = round(dis_count / population, 4)
        else:
            raw_pct = dis_row.get(DISABILITY_PCT_FIELD)
            dis_share = (
                round(float(raw_pct) / 100.0, 4)
                if isinstance(raw_pct, (int, float)) and raw_pct >= 0
                else None
            )

        need = compute_tract_need(income, dis_share)
        display_name = str(inc_row.get("NAME") or dis_row.get("NAME") or tract.name)
        results[tract.geoid] = TractEquity(
            geoid=tract.geoid,
            name=display_name,
            median_household_income_usd=round(income, 2) if income is not None else None,
            population=population,
            disability_count=dis_count,
            disability_share=dis_share,
            need_score=need,
        )

    return ACS_RELEASE_LABEL, results


def _http_get_json(url: str, params: Mapping[str, str] | None = None) -> dict[str, Any]:
    full_url = f"{url}?{urlencode(params)}" if params else url
    req = Request(full_url, headers={"User-Agent": USER_AGENT, "Accept": "application/json"})
    with urlopen(req, timeout=TIMEOUT_SECONDS) as resp:
        return json.loads(resp.read().decode("utf-8"))


def fetch_tracts_for_bbox(
    min_lon: float,
    min_lat: float,
    max_lon: float,
    max_lat: float,
) -> tuple[TractGeometry, ...]:
    """Fetch intersecting 11-digit Census tract polygons and centroids from TIGERweb."""
    data = _http_get_json(
        TIGERWEB_TRACTS_URL,
        {
            "where": "1=1",
            "geometry": f"{min_lon},{min_lat},{max_lon},{max_lat}",
            "geometryType": "esriGeometryEnvelope",
            "inSR": "4326",
            "spatialRel": "esriSpatialRelIntersects",
            "outFields": "GEOID,NAME,INTPTLAT,INTPTLON",
            "returnGeometry": "true",
            "outSR": "4326",
            "f": "json",
        },
    )
    if "error" in data:
        raise RuntimeError(f"TIGERweb tract query failed: {data['error']}")
    tracts: list[TractGeometry] = []
    for feat in data.get("features", []):
        attrs = feat.get("attributes", {})
        geoid = str(attrs.get("GEOID", "")).strip()
        if not geoid:
            continue
        raw_rings = feat.get("geometry", {}).get("rings", [])
        rings = tuple(
            tuple((float(pt[0]), float(pt[1])) for pt in ring if len(pt) >= 2)
            for ring in raw_rings
        )
        tracts.append(
            TractGeometry(
                geoid=geoid,
                name=str(attrs.get("NAME") or geoid),
                intpt_lat=float(attrs["INTPTLAT"]),
                intpt_lon=float(attrs["INTPTLON"]),
                rings=rings,
            )
        )
    return tuple(sorted(tracts, key=lambda t: t.geoid))


def _query_arcgis_tracts(
    url: str,
    geoids: Sequence[str],
    out_fields: str,
) -> list[Mapping[str, Any]]:
    rows: list[Mapping[str, Any]] = []
    for i in range(0, len(geoids), TRACT_BATCH_SIZE):
        batch = geoids[i : i + TRACT_BATCH_SIZE]
        for g in batch:
            if not (g.isdigit() and len(g) == 11):
                raise ValueError(f"Invalid Census tract GEOID: {g!r}")
        in_clause = ",".join(f"'{g}'" for g in batch)
        data = _http_get_json(
            url,
            {
                "where": f"GEOID IN ({in_clause})",
                "outFields": out_fields,
                "returnGeometry": "false",
                "f": "json",
            },
        )
        if "error" in data:
            raise RuntimeError(f"ArcGIS ACS query failed: {data['error']}")
        rows.extend(feat.get("attributes", {}) for feat in data.get("features", []))
    return rows


def fetch_acs_for_tracts(
    tracts: Sequence[TractGeometry],
    income_rows: Sequence[Mapping[str, Any]] | None = None,
) -> tuple[str, dict[str, TractEquity]]:
    """Fetch ACS 5-year income (B19049) and disability (B18101) attributes for tracts."""
    geoids = [t.geoid for t in tracts]
    if not geoids:
        return ACS_RELEASE_LABEL, {}
    resolved_income = (
        list(income_rows)
        if income_rows is not None
        else _query_arcgis_tracts(ACS_INCOME_URL, geoids, f"GEOID,NAME,{MEDIAN_INCOME_FIELD}")
    )
    disability_rows = _query_arcgis_tracts(
        ACS_DISABILITY_URL,
        geoids,
        f"GEOID,NAME,{TOTAL_POP_FIELD},{DISABILITY_NUM_FIELD},{DISABILITY_PCT_FIELD}",
    )
    return parse_acs_tract_data(resolved_income, disability_rows, tracts)


def load_city_barriers(slug: str, barriers_dir: Path = DEFAULT_BARRIERS_DIR) -> tuple[BarrierPoint, ...]:
    """Load barrier IDs and WGS84 coordinates for a city."""
    candidates = (barriers_dir / f"{slug}.json", barriers_dir / f"{slug}_barriers.geojson")
    path = next((p for p in candidates if p.is_file()), None)
    if path is None:
        raise FileNotFoundError(f"No barrier file found for {slug!r} in {barriers_dir}")
    data = json.loads(path.read_text(encoding="utf-8"))
    points: list[BarrierPoint] = []
    if data.get("type") == "FeatureCollection":
        for idx, feat in enumerate(data.get("features", [])):
            props = feat.get("properties", {})
            coords = feat.get("geometry", {}).get("coordinates", [])
            if len(coords) < 2:
                continue
            bid = str(props.get("id") or props.get("label_id") or f"{slug}-{idx}")
            points.append(BarrierPoint(id=bid, lat=float(coords[1]), lon=float(coords[0])))
    elif isinstance(data.get("barriers"), list):
        for idx, item in enumerate(data["barriers"]):
            bid = str(item.get("osm_ref") or item.get("id") or item.get("osm_id") or f"{slug}-{idx}")
            points.append(BarrierPoint(id=bid, lat=float(item["lat"]), lon=float(item["lon"])))
    return tuple(points)


def load_clinics_and_transit(
    slug: str, networks_dir: Path = DEFAULT_NETWORKS_DIR
) -> tuple[tuple[tuple[float, float], ...], tuple[tuple[float, float], ...]]:
    """Load (lat, lon) pairs for healthcare clinics and transit stops from data/networks/<slug>.json."""
    path = networks_dir / f"{slug}.json"
    data = json.loads(path.read_text(encoding="utf-8"))
    clinics: list[tuple[float, float]] = []
    transit: list[tuple[float, float]] = []
    for dest in data.get("destinations", []):
        coords = dest.get("coordinates")
        if not isinstance(coords, list) or len(coords) < 2:
            continue
        pt = (float(coords[1]), float(coords[0]))
        cat = str(dest.get("category", "")).lower()
        if cat == "healthcare":
            clinics.append(pt)
        elif cat == "transit":
            transit.append(pt)
    return tuple(clinics), tuple(transit)


def _nearest_distance_m(
    lat: float,
    lon: float,
    targets: Sequence[tuple[float, float]],
) -> float | None:
    if not targets:
        return None
    best = min(haversine_meters(lat, lon, t_lat, t_lon) for t_lat, t_lon in targets)
    return round(best, 1)


def score_city_barriers(
    barriers: Sequence[BarrierPoint],
    tracts: Sequence[TractGeometry],
    tract_equity: Mapping[str, TractEquity],
    clinics: Sequence[tuple[float, float]],
    transit: Sequence[tuple[float, float]],
) -> tuple[BarrierEquity, ...]:
    """Compute modeled equity score per barrier from tract need and clinic/transit distance."""
    scored: list[BarrierEquity] = []
    for barrier in barriers:
        geoid = assign_tract_geoid(barrier.lat, barrier.lon, tracts)
        tract_need = (
            tract_equity[geoid].need_score
            if geoid is not None and geoid in tract_equity
            else MISSING_METRIC_FALLBACK
        )
        clinic_m = _nearest_distance_m(barrier.lat, barrier.lon, clinics)
        transit_m = _nearest_distance_m(barrier.lat, barrier.lon, transit)
        score = compute_barrier_equity_score(tract_need, clinic_m, transit_m)
        scored.append(
            BarrierEquity(
                id=barrier.id,
                tract_geoid=geoid,
                tract_need=tract_need,
                nearest_clinic_m=clinic_m,
                nearest_transit_m=transit_m,
                equity_score=score,
            )
        )
    return tuple(scored)


def serialize_equity_payload(payload: Mapping[str, Any]) -> str:
    """Serialize compactly (one barrier per line) so equity files load fast."""
    header = {k: v for k, v in payload.items() if k not in {"tracts", "barriers"}}
    lines = ["{"]
    for key, value in header.items():
        lines.append(f"  {json.dumps(key)}: {json.dumps(value, separators=(',', ':'))},")

    tracts = payload.get("tracts", [])
    lines.append('  "tracts": [')
    for idx, item in enumerate(tracts):
        suffix = "," if idx < len(tracts) - 1 else ""
        lines.append(f"    {json.dumps(item, separators=(',', ':'))}{suffix}")
    lines.append("  ],")

    barriers = payload.get("barriers", [])
    lines.append('  "barriers": [')
    for idx, item in enumerate(barriers):
        suffix = "," if idx < len(barriers) - 1 else ""
        lines.append(f"    {json.dumps(item, separators=(',', ':'))}{suffix}")
    lines.append("  ]")
    lines.append("}")
    return "\n".join(lines) + "\n"


def build_city_equity(
    slug: str,
    *,
    barriers_dir: Path = DEFAULT_BARRIERS_DIR,
    networks_dir: Path = DEFAULT_NETWORKS_DIR,
    output_dir: Path = DEFAULT_OUTPUT_DIR,
) -> Path:
    """Fetch ACS tract data, score all barriers for one city, and save data/equity/<slug>.json."""
    barriers = load_city_barriers(slug, barriers_dir)
    clinics, transit = load_clinics_and_transit(slug, networks_dir)

    min_lon = min(b.lon for b in barriers)
    max_lon = max(b.lon for b in barriers)
    min_lat = min(b.lat for b in barriers)
    max_lat = max(b.lat for b in barriers)

    all_tracts = fetch_tracts_for_bbox(min_lon, min_lat, max_lon, max_lat)
    used_geoids = {
        geoid
        for b in barriers
        if (geoid := assign_tract_geoid(b.lat, b.lon, all_tracts)) is not None
    }
    tracts = tuple(t for t in all_tracts if t.geoid in used_geoids)
    release_name, tract_equity = fetch_acs_for_tracts(tracts)
    scored_barriers = score_city_barriers(barriers, tracts, tract_equity, clinics, transit)

    scores = [b.equity_score for b in scored_barriers]
    summary = {
        "mean_equity_score": round(sum(scores) / len(scores), 4) if scores else 0.0,
        "min_equity_score": min(scores) if scores else 0.0,
        "max_equity_score": max(scores) if scores else 0.0,
    }
    retrieved_iso = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    payload: dict[str, Any] = {
        "schema_version": SCHEMA_VERSION,
        "city": slug,
        "modeled": True,
        "acs_release": release_name,
        "source": "US Census Bureau ACS 5-Year (B19049, B18101 via ArcGIS Living Atlas) & TIGERweb",
        "license": "Public Domain (US Census Bureau) / ODbL-1.0 (OSM destinations)",
        "disclaimer": (
            "Modeled equity scores derived from aggregate Census ACS tract estimates and "
            "proximity to clinics and transit stops. Contains no individual disability data."
        ),
        "weights": {
            "tract_need": WEIGHT_TRACT_NEED,
            "clinic_proximity": WEIGHT_CLINIC_PROXIMITY,
            "transit_proximity": WEIGHT_TRANSIT_PROXIMITY,
        },
        "retrieved_at": retrieved_iso,
        "tract_count": len(tract_equity),
        "barrier_count": len(scored_barriers),
        "clinic_count": len(clinics),
        "transit_count": len(transit),
        "summary": summary,
        "tracts": [tract_equity[t.geoid].to_dict() for t in tracts if t.geoid in tract_equity],
        "barriers": [b.to_dict() for b in scored_barriers],
    }
    output_dir.mkdir(parents=True, exist_ok=True)
    out_path = output_dir / f"{slug}.json"
    out_path.write_text(serialize_equity_payload(payload), encoding="utf-8")
    return out_path


def run(cities: Iterable[str] = ALL_CITY_SLUGS) -> dict[str, Path]:
    """Build equity files for all specified cities."""
    return {slug: build_city_equity(slug) for slug in cities}


def main(argv: Sequence[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="Build Census ACS tract equity data and modeled barrier equity scores."
    )
    parser.add_argument(
        "--cities",
        nargs="+",
        default=list(ALL_CITY_SLUGS),
        choices=list(ALL_CITY_SLUGS),
    )
    args = parser.parse_args(argv)
    saved = run(args.cities)
    for slug, path in saved.items():
        data = json.loads(path.read_text(encoding="utf-8"))
        print(
            f"{slug:10s}: {data['tract_count']:3d} tracts, {data['barrier_count']:4d} barriers, "
            f"mean_equity={data['summary']['mean_equity_score']:.4f} -> {path.name}"
        )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
