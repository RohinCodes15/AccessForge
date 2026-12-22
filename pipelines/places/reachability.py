"""Count how many places have a modeled step-free route before and after repairs."""

from __future__ import annotations

import argparse
import json
import math
from collections import Counter
from collections.abc import Iterable, Mapping, Sequence
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from pipelines.barriers.import_barriers import haversine_meters

REPO_ROOT = Path(__file__).resolve().parents[2]
DEFAULT_PLACES_DIR = REPO_ROOT / "data" / "places"
DEFAULT_BARRIERS_DIR = REPO_ROOT / "data" / "barriers"
DEFAULT_SCENARIOS_DIR = REPO_ROOT / "data" / "scenarios"

DEFAULT_MAX_DISTANCE_METERS = 1200.0
DEFAULT_CORRIDOR_HALF_WIDTH_METERS = 35.0
METERS_PER_DEGREE_LAT = 111_320.0
SURFACE_BLOCKING_MIN_SEVERITY = 3

ALWAYS_STEP_BLOCKING_TYPES: frozenset[str] = frozenset(
    {"missing_curb_ramp", "steep_slope", "no_sidewalk", "obstruction"}
)


@dataclass(frozen=True)
class BarrierPoint:
    """Minimal barrier record used for modeled step-free corridor checks."""

    id: str
    barrier_type: str
    severity: int | None
    lat: float
    lon: float


@dataclass(frozen=True)
class PlacePoint:
    """Minimal destination place record."""

    id: str
    category: str
    name: str
    lat: float
    lon: float


@dataclass(frozen=True)
class ReachabilitySummary:
    """Modeled step-free reachability count before and after a list of repairs."""

    city: str
    origin_lat: float
    origin_lon: float
    max_distance_m: float
    corridor_half_width_m: float
    total_places: int
    within_range_places: int
    reachable_before: int
    reachable_after: int
    newly_reachable: int
    by_category_before: Mapping[str, int]
    by_category_after: Mapping[str, int]
    repaired_ids: tuple[str, ...]
    newly_reachable_place_ids: tuple[str, ...]
    modeled: bool = True


def is_step_blocking_barrier(barrier: BarrierPoint) -> bool:
    """Return True if the barrier blocks a modeled step-free route."""
    if barrier.barrier_type in ALWAYS_STEP_BLOCKING_TYPES:
        return True
    return (
        barrier.barrier_type == "surface_problem"
        and barrier.severity is not None
        and barrier.severity >= SURFACE_BLOCKING_MIN_SEVERITY
    )


def point_to_segment_distance_m(
    point_lat: float,
    point_lon: float,
    start_lat: float,
    start_lon: float,
    end_lat: float,
    end_lon: float,
) -> float:
    """Approximate perpendicular distance in meters from a point to a route segment."""
    ref_lat = (start_lat + end_lat) / 2.0
    cos_lat = math.cos(math.radians(ref_lat))
    sx, sy = 0.0, 0.0
    ex = (end_lon - start_lon) * METERS_PER_DEGREE_LAT * cos_lat
    ey = (end_lat - start_lat) * METERS_PER_DEGREE_LAT
    px = (point_lon - start_lon) * METERS_PER_DEGREE_LAT * cos_lat
    py = (point_lat - start_lat) * METERS_PER_DEGREE_LAT

    seg_len_sq = (ex - sx) ** 2 + (ey - sy) ** 2
    if seg_len_sq == 0.0:
        return math.hypot(px - sx, py - sy)

    t = max(0.0, min(1.0, ((px - sx) * (ex - sx) + (py - sy) * (ey - sy)) / seg_len_sq))
    proj_x = sx + t * (ex - sx)
    proj_y = sy + t * (ey - sy)
    return math.hypot(px - proj_x, py - proj_y)


def _is_route_step_free(
    origin_lat: float,
    origin_lon: float,
    place: PlacePoint,
    blocking_barriers: Sequence[BarrierPoint],
    corridor_half_width_m: float,
) -> bool:
    for barrier in blocking_barriers:
        if (
            point_to_segment_distance_m(
                barrier.lat,
                barrier.lon,
                origin_lat,
                origin_lon,
                place.lat,
                place.lon,
            )
            <= corridor_half_width_m
        ):
            return False
    return True


def count_step_free_reachability(
    *,
    city: str,
    origin: tuple[float, float],
    places: Sequence[PlacePoint],
    barriers: Sequence[BarrierPoint],
    repaired_barrier_ids: Iterable[str],
    max_distance_m: float = DEFAULT_MAX_DISTANCE_METERS,
    corridor_half_width_m: float = DEFAULT_CORRIDOR_HALF_WIDTH_METERS,
) -> ReachabilitySummary:
    """Count places with a modeled step-free route before and after repairs."""
    origin_lat, origin_lon = origin
    repaired_set = frozenset(str(bid).strip() for bid in repaired_barrier_ids if str(bid).strip())

    blocking_before = [b for b in barriers if is_step_blocking_barrier(b)]
    blocking_after = [b for b in blocking_before if b.id not in repaired_set]

    in_range = [
        p
        for p in places
        if haversine_meters(origin_lat, origin_lon, p.lat, p.lon) <= max_distance_m
    ]

    before_ids: set[str] = set()
    after_ids: set[str] = set()
    cat_before: Counter[str] = Counter()
    cat_after: Counter[str] = Counter()

    for place in in_range:
        if _is_route_step_free(
            origin_lat, origin_lon, place, blocking_before, corridor_half_width_m
        ):
            before_ids.add(place.id)
            cat_before[place.category] += 1
        if _is_route_step_free(
            origin_lat, origin_lon, place, blocking_after, corridor_half_width_m
        ):
            after_ids.add(place.id)
            cat_after[place.category] += 1

    newly_reachable_ids = tuple(sorted(after_ids - before_ids))
    return ReachabilitySummary(
        city=city,
        origin_lat=origin_lat,
        origin_lon=origin_lon,
        max_distance_m=max_distance_m,
        corridor_half_width_m=corridor_half_width_m,
        total_places=len(places),
        within_range_places=len(in_range),
        reachable_before=len(before_ids),
        reachable_after=len(after_ids),
        newly_reachable=len(newly_reachable_ids),
        by_category_before=dict(sorted(cat_before.items())),
        by_category_after=dict(sorted(cat_after.items())),
        repaired_ids=tuple(sorted(repaired_set)),
        newly_reachable_place_ids=newly_reachable_ids,
        modeled=True,
    )


def load_places_file(path: Path) -> tuple[PlacePoint, ...]:
    """Load PlacePoint records from data/places/<slug>.json."""
    data = json.loads(path.read_text(encoding="utf-8"))
    return tuple(
        PlacePoint(
            id=str(item["id"]),
            category=str(item["category"]),
            name=str(item["name"]),
            lat=float(item["lat"]),
            lon=float(item["lon"]),
        )
        for item in data.get("places", [])
    )


def load_barriers_file(path: Path) -> tuple[BarrierPoint, ...]:
    """Load BarrierPoint records from a GeoJSON FeatureCollection barrier file."""
    data = json.loads(path.read_text(encoding="utf-8"))
    points: list[BarrierPoint] = []
    for feature in data.get("features", []):
        props = feature.get("properties", {})
        lon, lat = feature["geometry"]["coordinates"]
        raw_sev = props.get("severity")
        severity = int(raw_sev) if isinstance(raw_sev, int) and not isinstance(raw_sev, bool) else None
        points.append(
            BarrierPoint(
                id=str(props.get("id") or props.get("label_id")),
                barrier_type=str(props["barrier_type"]),
                severity=severity,
                lat=float(lat),
                lon=float(lon),
            )
        )
    return tuple(points)


def _find_barrier_file(city: str, barriers_dir: Path) -> Path:
    for candidate in (barriers_dir / f"{city}_barriers.geojson", barriers_dir / f"{city}.json"):
        if candidate.is_file():
            return candidate
    raise FileNotFoundError(f"No barrier file found for city {city!r} in {barriers_dir}")


def _default_origin_for_city(city: str, scenarios_dir: Path) -> tuple[float, float]:
    scenario_path = scenarios_dir / f"{city}.json"
    scenario = json.loads(scenario_path.read_text(encoding="utf-8"))
    start = scenario["routes"][0]["start"]
    return float(start["latitude"]), float(start["longitude"])


def parse_args(argv: Sequence[str] | None = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Count modeled step-free reachable places before and after repairs."
    )
    parser.add_argument("--city", required=True, choices=("dc", "seattle", "fremont"))
    parser.add_argument(
        "--repairs",
        default="",
        help="Comma-separated barrier IDs repaired (e.g. ps-dc-1001,ps-dc-1002).",
    )
    parser.add_argument(
        "--origin",
        default=None,
        help="Optional origin as lat,lon (defaults to first scenario route start).",
    )
    parser.add_argument("--max-distance-m", type=float, default=DEFAULT_MAX_DISTANCE_METERS)
    parser.add_argument(
        "--corridor-half-width-m", type=float, default=DEFAULT_CORRIDOR_HALF_WIDTH_METERS
    )
    return parser.parse_args(argv)


def main(argv: Sequence[str] | None = None) -> int:
    args = parse_args(argv)
    places = load_places_file(DEFAULT_PLACES_DIR / f"{args.city}.json")
    barriers = load_barriers_file(_find_barrier_file(args.city, DEFAULT_BARRIERS_DIR))
    if args.origin:
        lat_s, lon_s = args.origin.split(",", 1)
        origin = (float(lat_s.strip()), float(lon_s.strip()))
    else:
        origin = _default_origin_for_city(args.city, DEFAULT_SCENARIOS_DIR)
    repairs = [item.strip() for item in args.repairs.split(",") if item.strip()]
    report = count_step_free_reachability(
        city=args.city,
        origin=origin,
        places=places,
        barriers=barriers,
        repaired_barrier_ids=repairs,
        max_distance_m=args.max_distance_m,
        corridor_half_width_m=args.corridor_half_width_m,
    )
    print(
        f"[modeled] {report.city}: {report.reachable_before} -> {report.reachable_after} "
        f"step-free reachable places (+{report.newly_reachable}, "
        f"{report.within_range_places}/{report.total_places} within {report.max_distance_m:g}m)"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
