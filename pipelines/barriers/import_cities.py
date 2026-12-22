"""Import Project Sidewalk barriers and citywide stats for cities in focus_areas.json."""

from __future__ import annotations

import argparse
import json
import math
from collections.abc import Mapping, Sequence
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path
from typing import Any
from urllib.parse import urlencode
from urllib.request import Request, urlopen

SCHEMA_VERSION = "2.0.0"
SOURCE_KEY = "project_sidewalk"
LICENSE_SPDX = "CC0-1.0"
LICENSE_URL = "https://creativecommons.org/publicdomain/zero/1.0/"
USER_AGENT = "AccessForge-AI/0.3 (Project Sidewalk multi-city import)"
DEFAULT_TIMEOUT_SECONDS = 60.0
COORD_DECIMALS = 6
DEDUP_RADIUS_METERS = 5.0
GRID_CELL_DEGREES = 0.0001
EARTH_RADIUS_METERS = 6_371_008.8
CURB_RAMP_MIN_SEVERITY = 3
MIN_SEVERITY = 1
MAX_SEVERITY = 5

REPO_ROOT = Path(__file__).resolve().parents[2]
DEFAULT_FOCUS_AREAS_PATH = REPO_ROOT / "data" / "cities" / "focus_areas.json"
DEFAULT_BARRIERS_DIR = REPO_ROOT / "data" / "barriers"
DEFAULT_STATS_PATH = REPO_ROOT / "data" / "cities" / "stats.json"

DIRECT_BARRIER_LABEL_TYPES: frozenset[str] = frozenset(
    {"NoCurbRamp", "Obstacle", "SurfaceProblem", "NoSidewalk"}
)
LABEL_TYPE_TO_BARRIER_TYPE: Mapping[str, str] = {
    "NoCurbRamp": "missing_curb_ramp",
    "CurbRamp": "missing_curb_ramp",
    "Obstacle": "obstruction",
    "SurfaceProblem": "surface_problem",
    "NoSidewalk": "no_sidewalk",
}

EXISTING_PS_CITIES: tuple[tuple[str, str, str], ...] = (
    ("dc", "Washington, DC", "https://sidewalk-dc.cs.washington.edu"),
    ("seattle", "Seattle, WA", "https://sidewalk-sea.cs.washington.edu"),
)


@dataclass(frozen=True)
class CityFocusArea:
    """City deployment configuration and 2 km focus bounding box."""

    slug: str
    name: str
    base_url: str
    min_lng: float
    min_lat: float
    max_lng: float
    max_lat: float

    def bbox_list(self) -> list[float]:
        return [self.min_lng, self.min_lat, self.max_lng, self.max_lat]

    def contains(self, lng: float, lat: float) -> bool:
        return self.min_lng <= lng <= self.max_lng and self.min_lat <= lat <= self.max_lat

    def raw_labels_url(self) -> str:
        bbox_str = f"{self.min_lng},{self.min_lat},{self.max_lng},{self.max_lat}"
        query = urlencode({"bbox": bbox_str, "filetype": "geojson"})
        return f"{self.base_url}/v3/api/rawLabels?{query}"

    def overall_stats_url(self) -> str:
        return f"{self.base_url}/v3/api/overallStats?filetype=json"


def load_focus_areas(path: Path = DEFAULT_FOCUS_AREAS_PATH) -> tuple[CityFocusArea, ...]:
    """Load focus area configurations from data/cities/focus_areas.json."""
    raw = json.loads(path.read_text(encoding="utf-8"))
    cities = raw.get("cities")
    if not isinstance(cities, list) or not cities:
        raise ValueError(f"Expected non-empty cities list in {path}")
    configs: list[CityFocusArea] = []
    for item in cities:
        min_lng, min_lat, max_lng, max_lat = (float(v) for v in item["bbox"])
        configs.append(
            CityFocusArea(
                slug=str(item["slug"]),
                name=str(item["name"]),
                base_url=str(item["base_url"]).rstrip("/"),
                min_lng=min_lng,
                min_lat=min_lat,
                max_lng=max_lng,
                max_lat=max_lat,
            )
        )
    return tuple(configs)


def haversine_meters(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    """Great-circle distance in meters between two WGS84 points."""
    phi1 = math.radians(lat1)
    phi2 = math.radians(lat2)
    d_phi = math.radians(lat2 - lat1)
    d_lambda = math.radians(lng2 - lng1)
    a = (
        math.sin(d_phi / 2.0) ** 2
        + math.cos(phi1) * math.cos(phi2) * math.sin(d_lambda / 2.0) ** 2
    )
    return 2.0 * EARTH_RADIUS_METERS * math.asin(math.sqrt(min(1.0, a)))


def should_include_label(label_type: object, severity: int | None, correct: object) -> bool:
    """Keep barrier labels and severe CurbRamp labels (>= 3); drop rejected labels."""
    if correct is False or not isinstance(label_type, str):
        return False
    if label_type in DIRECT_BARRIER_LABEL_TYPES:
        return True
    return (
        label_type == "CurbRamp"
        and severity is not None
        and severity >= CURB_RAMP_MIN_SEVERITY
    )


def _parse_severity(raw: object) -> int | None:
    if raw is None or isinstance(raw, bool):
        return None
    if isinstance(raw, int) and MIN_SEVERITY <= raw <= MAX_SEVERITY:
        return raw
    return None


def _deduplicate_features(
    features: list[dict[str, Any]],
    radius_m: float = DEDUP_RADIUS_METERS,
) -> list[dict[str, Any]]:
    ranked = sorted(
        features,
        key=lambda f: (
            0 if f["properties"].get("correct") is True else 1,
            -(f["properties"].get("severity") or 0),
            int(f["properties"]["label_id"]),
        ),
    )
    grid: dict[tuple[int, int], list[tuple[float, float]]] = {}
    kept: list[dict[str, Any]] = []
    for feature in ranked:
        lng, lat = feature["geometry"]["coordinates"]
        cx = int(math.floor(lat / GRID_CELL_DEGREES))
        cy = int(math.floor(lng / GRID_CELL_DEGREES))
        is_dup = False
        for dx in (-1, 0, 1):
            for dy in (-1, 0, 1):
                for prev_lat, prev_lng in grid.get((cx + dx, cy + dy), ()):
                    if haversine_meters(lat, lng, prev_lat, prev_lng) < radius_m:
                        is_dup = True
                        break
                if is_dup:
                    break
            if is_dup:
                break
        if not is_dup:
            kept.append(feature)
            grid.setdefault((cx, cy), []).append((lat, lng))
    return sorted(kept, key=lambda f: int(f["properties"]["label_id"]))


def normalize_city_barriers(
    payload: object,
    city: CityFocusArea,
    *,
    retrieved_at: datetime | None = None,
    dedup_radius_m: float = DEDUP_RADIUS_METERS,
) -> dict[str, Any]:
    """Filter, round, strip unused fields, and deduplicate rawLabels GeoJSON."""
    if not isinstance(payload, dict) or payload.get("type") != "FeatureCollection":
        raise ValueError(f"Expected GeoJSON FeatureCollection for {city.name}")
    raw_features = payload.get("features")
    if not isinstance(raw_features, list):
        raise ValueError(f"Expected features list for {city.name}")

    ts = retrieved_at or datetime.now(timezone.utc)
    retrieved_iso = ts.strftime("%Y-%m-%dT%H:%M:%SZ")

    cleaned: list[dict[str, Any]] = []
    for feature in raw_features:
        if not isinstance(feature, dict) or feature.get("type") != "Feature":
            continue
        geom = feature.get("geometry")
        props = feature.get("properties")
        if not isinstance(geom, dict) or geom.get("type") != "Point" or not isinstance(props, dict):
            continue
        coords = geom.get("coordinates")
        if (
            not isinstance(coords, list)
            or len(coords) != 2
            or not all(isinstance(c, (int, float)) and not isinstance(c, bool) for c in coords)
        ):
            continue

        lng = round(float(coords[0]), COORD_DECIMALS)
        lat = round(float(coords[1]), COORD_DECIMALS)
        if not city.contains(lng, lat):
            continue

        label_type = props.get("label_type")
        severity = _parse_severity(props.get("severity"))
        correct = props.get("correct")
        if not should_include_label(label_type, severity, correct):
            continue

        raw_id = props.get("label_id")
        if isinstance(raw_id, bool) or not isinstance(raw_id, int):
            continue

        date_str = str(
            props.get("time_created") or props.get("date") or props.get("image_capture_date") or retrieved_iso
        ).strip()
        raw_tags = props.get("tags")
        tags = (
            [str(t).strip() for t in raw_tags if isinstance(t, str) and t.strip()]
            if isinstance(raw_tags, list)
            else []
        )
        region_name = str(props.get("region_name") or city.name).strip()
        image_capture_date = str(props.get("image_capture_date") or date_str[:7]).strip()

        cleaned.append(
            {
                "type": "Feature",
                "geometry": {"type": "Point", "coordinates": [lng, lat]},
                "properties": {
                    "id": f"ps-{city.slug}-{raw_id}",
                    "label_id": raw_id,
                    "barrier_type": LABEL_TYPE_TO_BARRIER_TYPE[str(label_type)],
                    "label_type": str(label_type),
                    "severity": severity,
                    "date": date_str,
                    "source": SOURCE_KEY,
                    "license": LICENSE_SPDX,
                    "modeled": False,
                    "correct": True if correct is True else None,
                    "region_name": region_name,
                    "tags": tags,
                    "image_capture_date": image_capture_date,
                },
            }
        )

    deduped = (
        _deduplicate_features(cleaned, radius_m=dedup_radius_m)
        if dedup_radius_m > 0
        else sorted(cleaned, key=lambda f: int(f["properties"]["label_id"]))
    )
    return {
        "type": "FeatureCollection",
        "schema_version": SCHEMA_VERSION,
        "city": city.slug,
        "source": SOURCE_KEY,
        "source_name": f"Project Sidewalk ({city.name})",
        "source_url": city.raw_labels_url(),
        "license": LICENSE_SPDX,
        "license_url": LICENSE_URL,
        "modeled": False,
        "bbox": city.bbox_list(),
        "retrieved_at": retrieved_iso,
        "count": len(deduped),
        "features": deduped,
    }


def serialize_feature_collection(collection: Mapping[str, Any]) -> str:
    """Serialize FeatureCollection compactly (one feature per line)."""
    header = {k: v for k, v in collection.items() if k != "features"}
    lines = ["{"]
    for key, value in header.items():
        lines.append(f"  {json.dumps(key)}: {json.dumps(value, separators=(',', ':'))},")
    features = collection.get("features", [])
    if not features:
        lines.append('  "features": []')
    else:
        lines.append('  "features": [')
        last = len(features) - 1
        for idx, feat in enumerate(features):
            suffix = "," if idx < last else ""
            lines.append(f"    {json.dumps(feat, separators=(',', ':'))}{suffix}")
        lines.append("  ]")
    lines.append("}")
    return "\n".join(lines) + "\n"


def _fetch_json(url: str, timeout_seconds: float = DEFAULT_TIMEOUT_SECONDS) -> Any:
    req = Request(
        url,
        headers={"User-Agent": USER_AGENT, "Accept": "application/geo+json, application/json"},
    )
    with urlopen(req, timeout=timeout_seconds) as resp:
        return json.loads(resp.read().decode("utf-8"))


def run(
    *,
    focus_areas_path: Path = DEFAULT_FOCUS_AREAS_PATH,
    barriers_dir: Path = DEFAULT_BARRIERS_DIR,
    stats_path: Path = DEFAULT_STATS_PATH,
    timeout_seconds: float = DEFAULT_TIMEOUT_SECONDS,
) -> tuple[dict[str, int], Path]:
    """Import barriers for all focus-area cities and save citywide stats."""
    cities = load_focus_areas(focus_areas_path)
    barriers_dir.mkdir(parents=True, exist_ok=True)
    stats_path.parent.mkdir(parents=True, exist_ok=True)

    retrieved_iso = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    counts: dict[str, int] = {}
    citywide_stats: dict[str, Any] = {}

    for city in cities:
        raw_labels = _fetch_json(city.raw_labels_url(), timeout_seconds=timeout_seconds)
        normalized = normalize_city_barriers(raw_labels, city)
        out_path = barriers_dir / f"{city.slug}.json"
        out_path.write_text(serialize_feature_collection(normalized), encoding="utf-8")
        counts[city.slug] = int(normalized["count"])

        stats_url = city.overall_stats_url()
        raw_stats = _fetch_json(stats_url, timeout_seconds=timeout_seconds)
        citywide_stats[city.slug] = {
            **raw_stats,
            "city": city.slug,
            "name": city.name,
            "source": SOURCE_KEY,
            "source_url": stats_url,
            "license": LICENSE_SPDX,
            "license_url": LICENSE_URL,
            "retrieved_at": retrieved_iso,
        }

    for slug, name, base_url in EXISTING_PS_CITIES:
        if slug in citywide_stats:
            continue
        stats_url = f"{base_url}/v3/api/overallStats?filetype=json"
        raw_stats = _fetch_json(stats_url, timeout_seconds=timeout_seconds)
        citywide_stats[slug] = {
            **raw_stats,
            "city": slug,
            "name": name,
            "source": SOURCE_KEY,
            "source_url": stats_url,
            "license": LICENSE_SPDX,
            "license_url": LICENSE_URL,
            "retrieved_at": retrieved_iso,
        }

    stats_doc = {
        "schema_version": "1.0.0",
        "source": SOURCE_KEY,
        "license": LICENSE_SPDX,
        "license_url": LICENSE_URL,
        "retrieved_at": retrieved_iso,
        "cities": dict(sorted(citywide_stats.items())),
    }
    stats_path.write_text(json.dumps(stats_doc, indent=2, sort_keys=True) + "\n", encoding="utf-8")
    return counts, stats_path


def main(argv: Sequence[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="Import Project Sidewalk barriers and citywide stats for focus-area cities."
    )
    parser.add_argument("--focus-areas", type=Path, default=DEFAULT_FOCUS_AREAS_PATH)
    parser.add_argument("--barriers-dir", type=Path, default=DEFAULT_BARRIERS_DIR)
    parser.add_argument("--stats-path", type=Path, default=DEFAULT_STATS_PATH)
    parser.add_argument("--timeout", type=float, default=DEFAULT_TIMEOUT_SECONDS)
    args = parser.parse_args(argv)
    counts, stats_path = run(
        focus_areas_path=args.focus_areas,
        barriers_dir=args.barriers_dir,
        stats_path=args.stats_path,
        timeout_seconds=args.timeout,
    )
    for slug, count in counts.items():
        print(f"Saved {count} barriers for {slug}")
    print(f"Saved citywide stats to {stats_path}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
