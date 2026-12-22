"""Import Project Sidewalk barriers for downtown DC and Seattle into data/barriers/."""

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
DEFAULT_TIMEOUT_SECONDS = 60.0
DEFAULT_OUTPUT_DIR = Path(__file__).resolve().parents[2] / "data" / "barriers"
USER_AGENT = "AccessForge-AI/0.2 (Project Sidewalk barrier import)"
LICENSE_SPDX = "CC0-1.0"
LICENSE_URL = "https://creativecommons.org/publicdomain/zero/1.0/"
COORD_DECIMALS = 6
DEDUP_RADIUS_METERS = 5.0
GRID_CELL_DEGREES = 0.0001
EARTH_RADIUS_METERS = 6_371_008.8
CURB_RAMP_MIN_SEVERITY = 3
MIN_SEVERITY = 1
MAX_SEVERITY = 5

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


@dataclass(frozen=True)
class BoundingBox:
    """Geographic bounding box in WGS84 (EPSG:4326)."""

    min_lng: float
    min_lat: float
    max_lng: float
    max_lat: float

    def to_query_param(self) -> str:
        """Format as Project Sidewalk bbox query parameter (minLng,minLat,maxLng,maxLat)."""
        return f"{self.min_lng},{self.min_lat},{self.max_lng},{self.max_lat}"

    def to_list(self) -> list[float]:
        """Return GeoJSON RFC 7946 bbox array."""
        return [self.min_lng, self.min_lat, self.max_lng, self.max_lat]

    def contains(self, lng: float, lat: float) -> bool:
        """Return True if (lng, lat) lies within this bounding box (inclusive)."""
        return self.min_lng <= lng <= self.max_lng and self.min_lat <= lat <= self.max_lat


@dataclass(frozen=True)
class BarrierImportConfig:
    """Configuration for importing Project Sidewalk barriers for a city area."""

    slug: str
    name: str
    base_url: str
    bbox: BoundingBox

    def request_url(self) -> str:
        """Build the Project Sidewalk v3 rawLabels GeoJSON URL."""
        query = urlencode({"bbox": self.bbox.to_query_param(), "filetype": "geojson"})
        return f"{self.base_url}/v3/api/rawLabels?{query}"


# Downtown areas (~2 km across N-S) covering all featured demo places in demo-places.json.
CITY_AREAS: tuple[BarrierImportConfig, ...] = (
    BarrierImportConfig(
        slug="dc",
        name="Washington, DC",
        base_url="https://sidewalk-dc.cs.washington.edu",
        bbox=BoundingBox(min_lng=-77.053, min_lat=38.894, max_lng=-77.003, max_lat=38.909),
    ),
    BarrierImportConfig(
        slug="seattle",
        name="Seattle",
        base_url="https://sidewalk-sea.cs.washington.edu",
        bbox=BoundingBox(
            min_lng=-122.337, min_lat=47.596, max_lng=-122.299, max_lat=47.614
        ),
    ),
)


def haversine_meters(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    """Compute great-circle distance in meters between two WGS84 points."""
    phi1 = math.radians(lat1)
    phi2 = math.radians(lat2)
    d_phi = math.radians(lat2 - lat1)
    d_lambda = math.radians(lng2 - lng1)
    a = (
        math.sin(d_phi / 2.0) ** 2
        + math.cos(phi1) * math.cos(phi2) * math.sin(d_lambda / 2.0) ** 2
    )
    return 2.0 * EARTH_RADIUS_METERS * math.asin(math.sqrt(min(1.0, a)))


def parse_severity(raw: object) -> int | None:
    """Parse optional Project Sidewalk severity (1..5), returning None if absent/invalid."""
    if raw is None or isinstance(raw, bool):
        return None
    if isinstance(raw, int) and MIN_SEVERITY <= raw <= MAX_SEVERITY:
        return raw
    return None


def should_include_label(label_type: object, severity: int | None, correct: object) -> bool:
    """Keep barrier labels and severe CurbRamp labels (>=3); exclude rejected labels."""
    if correct is False or not isinstance(label_type, str):
        return False
    if label_type in DIRECT_BARRIER_LABEL_TYPES:
        return True
    return label_type == "CurbRamp" and severity is not None and severity >= CURB_RAMP_MIN_SEVERITY


def _extract_date(raw_props: Mapping[str, Any], fallback_iso: str) -> str:
    for key in ("time_created", "date", "image_capture_date"):
        value = raw_props.get(key)
        if isinstance(value, str) and value.strip():
            return value.strip()
    return fallback_iso


def _deduplicate_features(
    features: list[dict[str, Any]],
    radius_m: float = DEDUP_RADIUS_METERS,
) -> list[dict[str, Any]]:
    """Drop spatial duplicates within radius_m, keeping agreed/higher-severity records."""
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
        is_duplicate = False
        for dx in (-1, 0, 1):
            for dy in (-1, 0, 1):
                for prev_lat, prev_lng in grid.get((cx + dx, cy + dy), ()):
                    if haversine_meters(lat, lng, prev_lat, prev_lng) < radius_m:
                        is_duplicate = True
                        break
                if is_duplicate:
                    break
            if is_duplicate:
                break
        if not is_duplicate:
            kept.append(feature)
            grid.setdefault((cx, cy), []).append((lat, lng))
    return sorted(kept, key=lambda f: int(f["properties"]["label_id"]))


def _normalize_feature(
    feature: object,
    config: BarrierImportConfig,
    retrieved_iso: str,
) -> dict[str, Any] | None:
    if not isinstance(feature, dict) or feature.get("type") != "Feature":
        raise ValueError(f"Invalid GeoJSON Feature in {config.name}")
    raw_props = feature.get("properties")
    if not isinstance(raw_props, dict):
        raise ValueError(f"Feature missing properties dict in {config.name}")

    geometry = feature.get("geometry")
    if not isinstance(geometry, dict) or geometry.get("type") != "Point":
        raise ValueError(f"Feature missing Point geometry in {config.name}")
    coords = geometry.get("coordinates")
    if (
        not isinstance(coords, list)
        or len(coords) != 2
        or not all(isinstance(c, (int, float)) and not isinstance(c, bool) for c in coords)
    ):
        raise ValueError(f"Feature has invalid Point coordinates in {config.name}")

    lng = round(float(coords[0]), COORD_DECIMALS)
    lat = round(float(coords[1]), COORD_DECIMALS)
    if not (-180.0 <= lng <= 180.0 and -90.0 <= lat <= 90.0):
        raise ValueError(f"Feature coordinates out of WGS84 range in {config.name}")
    if not config.bbox.contains(lng, lat):
        return None

    label_type = raw_props.get("label_type")
    severity = parse_severity(raw_props.get("severity"))
    correct = raw_props.get("correct")
    if not should_include_label(label_type, severity, correct):
        return None

    raw_label_id = raw_props.get("label_id")
    if isinstance(raw_label_id, bool) or not isinstance(raw_label_id, int):
        raise ValueError(f"Feature missing integer label_id in {config.name}")

    date_str = _extract_date(raw_props, retrieved_iso)
    raw_tags = raw_props.get("tags")
    tags = (
        [str(tag).strip() for tag in raw_tags if isinstance(tag, str) and tag.strip()]
        if isinstance(raw_tags, list)
        else []
    )
    region_name = str(raw_props.get("region_name") or config.name).strip()
    image_capture_date = str(raw_props.get("image_capture_date") or date_str[:7]).strip()

    compact_props: dict[str, Any] = {
        "id": f"ps-{config.slug}-{raw_label_id}",
        "label_id": raw_label_id,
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
    }
    return {
        "type": "Feature",
        "geometry": {"type": "Point", "coordinates": [lng, lat]},
        "properties": compact_props,
    }


def normalize_feature_collection(
    payload: object,
    config: BarrierImportConfig,
    *,
    retrieved_at: datetime | None = None,
    dedup_radius_m: float = DEDUP_RADIUS_METERS,
) -> dict[str, Any]:
    """Validate rawLabels GeoJSON, filter barriers, round coords, drop unused fields, and dedup."""
    if not isinstance(payload, dict) or payload.get("type") != "FeatureCollection":
        raise ValueError(f"Expected GeoJSON FeatureCollection for {config.name}")

    raw_features = payload.get("features")
    if not isinstance(raw_features, list):
        raise ValueError(f"Expected features list for {config.name}")

    ts = retrieved_at or datetime.now(timezone.utc)
    retrieved_iso = ts.strftime("%Y-%m-%dT%H:%M:%SZ")

    normalized_features: list[dict[str, Any]] = []
    for feature in raw_features:
        item = _normalize_feature(feature, config, retrieved_iso)
        if item is not None:
            normalized_features.append(item)

    deduped = (
        _deduplicate_features(normalized_features, radius_m=dedup_radius_m)
        if dedup_radius_m > 0
        else sorted(normalized_features, key=lambda f: int(f["properties"]["label_id"]))
    )

    return {
        "type": "FeatureCollection",
        "schema_version": SCHEMA_VERSION,
        "city": config.slug,
        "source": SOURCE_KEY,
        "source_name": f"Project Sidewalk ({config.name})",
        "source_url": config.request_url(),
        "license": LICENSE_SPDX,
        "license_url": LICENSE_URL,
        "modeled": False,
        "bbox": config.bbox.to_list(),
        "retrieved_at": retrieved_iso,
        "count": len(deduped),
        "features": deduped,
    }


def fetch_city_barriers(
    config: BarrierImportConfig,
    timeout_seconds: float = DEFAULT_TIMEOUT_SECONDS,
) -> dict[str, Any]:
    """Fetch and normalize Project Sidewalk barriers for a configured city area."""
    request = Request(
        config.request_url(),
        headers={"User-Agent": USER_AGENT, "Accept": "application/geo+json, application/json"},
    )
    with urlopen(request, timeout=timeout_seconds) as response:
        raw_bytes = response.read()
    payload = json.loads(raw_bytes.decode("utf-8"))
    return normalize_feature_collection(payload, config)


def serialize_feature_collection(feature_collection: Mapping[str, Any]) -> str:
    """Serialize FeatureCollection compactly (one feature per line) for fast loading."""
    header = {k: v for k, v in feature_collection.items() if k != "features"}
    lines = ["{"]
    for key, value in header.items():
        lines.append(f"  {json.dumps(key)}: {json.dumps(value, separators=(',', ':'))},")
    features = feature_collection.get("features", [])
    if not features:
        lines.append('  "features": []')
    else:
        lines.append('  "features": [')
        last_idx = len(features) - 1
        for idx, feature in enumerate(features):
            suffix = "," if idx < last_idx else ""
            lines.append(f"    {json.dumps(feature, separators=(',', ':'))}{suffix}")
        lines.append("  ]")
    lines.append("}")
    return "\n".join(lines) + "\n"


def save_city_barriers(
    config: BarrierImportConfig,
    feature_collection: Mapping[str, Any],
    output_dir: Path,
) -> Path:
    """Save normalized compact GeoJSON FeatureCollection to output_dir."""
    output_dir.mkdir(parents=True, exist_ok=True)
    output_path = output_dir / f"{config.slug}_barriers.geojson"
    output_path.write_text(
        serialize_feature_collection(feature_collection),
        encoding="utf-8",
    )
    return output_path


def run(
    output_dir: Path = DEFAULT_OUTPUT_DIR,
    cities: Sequence[BarrierImportConfig] = CITY_AREAS,
    timeout_seconds: float = DEFAULT_TIMEOUT_SECONDS,
) -> dict[str, Path]:
    """Fetch and save Project Sidewalk barriers for all configured city areas."""
    saved_paths: dict[str, Path] = {}
    for city in cities:
        collection = fetch_city_barriers(city, timeout_seconds=timeout_seconds)
        saved_paths[city.slug] = save_city_barriers(city, collection, output_dir)
    return saved_paths


def parse_args(argv: Sequence[str] | None = None) -> argparse.Namespace:
    """Parse command-line arguments."""
    parser = argparse.ArgumentParser(
        description="Import Project Sidewalk barriers for downtown DC and Seattle areas.",
    )
    parser.add_argument(
        "--output-dir",
        type=Path,
        default=DEFAULT_OUTPUT_DIR,
        help="Directory where GeoJSON files will be saved.",
    )
    parser.add_argument(
        "--timeout",
        type=float,
        default=DEFAULT_TIMEOUT_SECONDS,
        help="HTTP request timeout in seconds.",
    )
    return parser.parse_args(argv)


def main(argv: Sequence[str] | None = None) -> int:
    """CLI entrypoint."""
    args = parse_args(argv)
    saved = run(output_dir=args.output_dir, timeout_seconds=args.timeout)
    for slug, path in saved.items():
        data = json.loads(path.read_text(encoding="utf-8"))
        print(f"Saved {data['count']} {slug} barriers to {path}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
