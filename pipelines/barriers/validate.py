"""Validate all barrier files in data/barriers/ for geometry, schema, provenance, and dedup."""

from __future__ import annotations

import argparse
import json
import math
from collections import Counter
from collections.abc import Mapping, Sequence
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from pipelines.barriers.import_barriers import (
    CITY_AREAS,
    GRID_CELL_DEGREES,
    MAX_SEVERITY,
    MIN_SEVERITY,
    BoundingBox,
    haversine_meters,
)
from pipelines.barriers.osm_tags import CITY_BBOXES as OSM_CITY_BBOXES

DEFAULT_BARRIERS_DIR = Path(__file__).resolve().parents[2] / "data" / "barriers"
DUPLICATE_RADIUS_METERS = 5.0
MAX_REPORTED_ERRORS_PER_FILE = 25

KNOWN_BARRIER_TYPES: frozenset[str] = frozenset(
    {
        "missing_curb_ramp",
        "surface_problem",
        "obstruction",
        "no_sidewalk",
        "steep_slope",
    }
)


def _default_city_bboxes() -> dict[str, BoundingBox]:
    boxes: dict[str, BoundingBox] = {area.slug: area.bbox for area in CITY_AREAS}
    for slug, osm_box in OSM_CITY_BBOXES.items():
        boxes[slug] = BoundingBox(
            min_lng=osm_box.west,
            min_lat=osm_box.south,
            max_lng=osm_box.east,
            max_lat=osm_box.north,
        )
    return boxes


CITY_BOUNDING_BOXES: Mapping[str, BoundingBox] = _default_city_bboxes()


@dataclass(frozen=True)
class ValidationResult:
    """Validation report for a single city barrier file."""

    city: str
    path: Path
    total: int
    by_type: Mapping[str, int]
    sources: tuple[str, ...]
    licenses: tuple[str, ...]
    errors: tuple[str, ...]

    @property
    def ok(self) -> bool:
        return not self.errors


def _infer_city_slug(path: Path, payload: Mapping[str, Any]) -> str:
    raw_city = payload.get("city")
    if isinstance(raw_city, str) and raw_city.strip():
        return raw_city.strip().lower()
    stem = path.stem.lower()
    return stem.split("_", 1)[0]


def _is_finite_number(value: object) -> bool:
    return isinstance(value, (int, float)) and not isinstance(value, bool) and math.isfinite(float(value))


def _check_feature(
    index: int,
    feature: object,
    bbox: BoundingBox,
    grid: dict[tuple[int, int], list[tuple[float, float, str]]],
    radius_m: float,
    by_type: Counter[str],
    sources: set[str],
    licenses: set[str],
) -> list[str]:
    errors: list[str] = []
    if not isinstance(feature, dict) or feature.get("type") != "Feature":
        return [f"feature[{index}]: must be a GeoJSON Feature object"]

    props = feature.get("properties")
    if not isinstance(props, dict):
        return [f"feature[{index}]: missing properties object"]

    feat_id = str(props.get("id") or props.get("label_id") or f"index-{index}")

    geometry = feature.get("geometry")
    coords = geometry.get("coordinates") if isinstance(geometry, dict) else None
    if (
        not isinstance(geometry, dict)
        or geometry.get("type") != "Point"
        or not isinstance(coords, list)
        or len(coords) != 2
        or not (_is_finite_number(coords[0]) and _is_finite_number(coords[1]))
    ):
        errors.append(f"{feat_id}: invalid Point geometry/coordinates")
    else:
        lng, lat = float(coords[0]), float(coords[1])
        if not (-180.0 <= lng <= 180.0 and -90.0 <= lat <= 90.0):
            errors.append(f"{feat_id}: coordinates out of WGS84 range ({lng}, {lat})")
        elif not bbox.contains(lng, lat):
            errors.append(f"{feat_id}: coordinates ({lng}, {lat}) outside city bbox")
        else:
            cx = int(math.floor(lat / GRID_CELL_DEGREES))
            cy = int(math.floor(lng / GRID_CELL_DEGREES))
            for dx in (-1, 0, 1):
                for dy in (-1, 0, 1):
                    for prev_lat, prev_lng, prev_id in grid.get((cx + dx, cy + dy), ()):
                        dist = haversine_meters(lat, lng, prev_lat, prev_lng)
                        if dist < radius_m:
                            errors.append(
                                f"{feat_id}: duplicate within {radius_m:g}m of {prev_id} ({dist:.2f}m)"
                            )
            grid.setdefault((cx, cy), []).append((lat, lng, feat_id))

    barrier_type = props.get("barrier_type")
    if not isinstance(barrier_type, str) or barrier_type not in KNOWN_BARRIER_TYPES:
        errors.append(f"{feat_id}: unknown barrier_type {barrier_type!r}")
    else:
        by_type[barrier_type] += 1

    severity = props.get("severity")
    if severity is not None:
        if (
            isinstance(severity, bool)
            or not isinstance(severity, int)
            or not (MIN_SEVERITY <= severity <= MAX_SEVERITY)
        ):
            errors.append(f"{feat_id}: severity must be 1..5 or null, got {severity!r}")

    source = props.get("source")
    if not isinstance(source, str) or not source.strip():
        errors.append(f"{feat_id}: missing source")
    else:
        sources.add(source.strip())

    license_val = props.get("license")
    if not isinstance(license_val, str) or not license_val.strip():
        errors.append(f"{feat_id}: missing license")
    else:
        licenses.add(license_val.strip())

    return errors


def validate_barrier_file(
    path: Path,
    *,
    city_bboxes: Mapping[str, BoundingBox] = CITY_BOUNDING_BOXES,
    radius_m: float = DUPLICATE_RADIUS_METERS,
) -> ValidationResult:
    """Validate a single GeoJSON barrier file and return a ValidationResult."""
    try:
        payload = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as error:
        return ValidationResult(
            city=path.stem.lower(),
            path=path,
            total=0,
            by_type={},
            sources=(),
            licenses=(),
            errors=(f"failed to parse JSON: {error}",),
        )

    if not isinstance(payload, dict) or payload.get("type") != "FeatureCollection":
        return ValidationResult(
            city=path.stem.lower(),
            path=path,
            total=0,
            by_type={},
            sources=(),
            licenses=(),
            errors=("top-level object must be a GeoJSON FeatureCollection",),
        )

    city = _infer_city_slug(path, payload)
    errors: list[str] = []
    bbox = city_bboxes.get(city)
    if bbox is None:
        errors.append(f"no bounding box configured for city {city!r}")
        bbox = BoundingBox(-180.0, -90.0, 180.0, 90.0)

    if not isinstance(payload.get("source"), str) or not str(payload["source"]).strip():
        errors.append("top-level source is missing")
    if not isinstance(payload.get("license"), str) or not str(payload["license"]).strip():
        errors.append("top-level license is missing")

    features = payload.get("features")
    if not isinstance(features, list) or not features:
        errors.append("features must be a non-empty list")
        features = []

    by_type: Counter[str] = Counter()
    sources: set[str] = set()
    licenses: set[str] = set()
    grid: dict[tuple[int, int], list[tuple[float, float, str]]] = {}

    for idx, feature in enumerate(features):
        errors.extend(
            _check_feature(idx, feature, bbox, grid, radius_m, by_type, sources, licenses)
        )

    return ValidationResult(
        city=city,
        path=path,
        total=len(features),
        by_type=dict(sorted(by_type.items())),
        sources=tuple(sorted(sources)),
        licenses=tuple(sorted(licenses)),
        errors=tuple(errors),
    )


def validate_directory(
    barriers_dir: Path = DEFAULT_BARRIERS_DIR,
    *,
    city_bboxes: Mapping[str, BoundingBox] = CITY_BOUNDING_BOXES,
    radius_m: float = DUPLICATE_RADIUS_METERS,
) -> tuple[ValidationResult, ...]:
    """Validate every .json and .geojson barrier file in barriers_dir."""
    if not barriers_dir.is_dir():
        raise FileNotFoundError(f"Barriers directory not found: {barriers_dir}")
    paths = sorted(
        p for p in barriers_dir.iterdir() if p.is_file() and p.suffix in {".json", ".geojson"}
    )
    return tuple(
        validate_barrier_file(p, city_bboxes=city_bboxes, radius_m=radius_m) for p in paths
    )


def format_summary(results: Sequence[ValidationResult]) -> str:
    """Format a human-readable per-city validation summary."""
    lines: list[str] = []
    for result in results:
        status = "OK" if result.ok else f"FAIL ({len(result.errors)} errors)"
        type_parts = ", ".join(f"{k}={v}" for k, v in result.by_type.items()) or "none"
        sources_str = ", ".join(result.sources) or "none"
        licenses_str = ", ".join(result.licenses) or "none"
        lines.append(
            f"[{status}] {result.city} ({result.path.name}): "
            f"{result.total} barriers | types: {type_parts} | "
            f"sources: {sources_str} | licenses: {licenses_str}"
        )
        for err in result.errors[:MAX_REPORTED_ERRORS_PER_FILE]:
            lines.append(f"  - {err}")
        if len(result.errors) > MAX_REPORTED_ERRORS_PER_FILE:
            extra = len(result.errors) - MAX_REPORTED_ERRORS_PER_FILE
            lines.append(f"  - ... and {extra} more errors")
    return "\n".join(lines)


def parse_args(argv: Sequence[str] | None = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Validate all barrier files in data/barriers/.")
    parser.add_argument(
        "--barriers-dir",
        type=Path,
        default=DEFAULT_BARRIERS_DIR,
        help="Directory containing barrier .json/.geojson files.",
    )
    parser.add_argument(
        "--radius-m",
        type=float,
        default=DUPLICATE_RADIUS_METERS,
        help="Minimum allowed distance in meters between barriers (default: 5.0).",
    )
    return parser.parse_args(argv)


def main(argv: Sequence[str] | None = None) -> int:
    args = parse_args(argv)
    results = validate_directory(args.barriers_dir, radius_m=args.radius_m)
    if not results:
        print(f"No barrier files found in {args.barriers_dir}")
        return 1
    print(format_summary(results))
    return 0 if all(r.ok for r in results) else 1


if __name__ == "__main__":
    raise SystemExit(main())
