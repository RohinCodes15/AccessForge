"""OSM tag-based barrier fallback for cities without an official barrier dataset.

Flags OpenStreetMap elements tagged with kerb=raised, highway=steps, sidewalk=no,
wheelchair=no, or rough pedestrian surfaces as inferred barriers with
source="osm_inferred", license="ODbL-1.0", modeled=True, and their OSM element ID,
matching the unified GeoJSON FeatureCollection schema used for DC and Seattle.
"""

from __future__ import annotations

import argparse
import json
import math
from collections import Counter
from collections.abc import Iterable, Mapping, Sequence
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path
from typing import Any
from urllib.parse import urlencode
from urllib.request import Request, urlopen

from pipelines.barriers.import_barriers import (
    COORD_DECIMALS,
    DEDUP_RADIUS_METERS,
    GRID_CELL_DEGREES,
    SCHEMA_VERSION,
    haversine_meters,
    serialize_feature_collection,
)

SOURCE_NAME = "osm_inferred"
SOURCE_LABEL = "OpenStreetMap (tag-inferred fallback)"
SOURCE_URL = "https://www.openstreetmap.org/copyright"
LICENSE_SPDX = "ODbL-1.0"
LICENSE_URL = "https://opendatacommons.org/licenses/odbl/1-0/"
USER_AGENT = "AccessForge-barriers/0.2 (OSM barrier fallback pipeline)"
TIMEOUT_S = 120

OVERPASS_URLS: tuple[str, ...] = (
    "https://overpass-api.de/api/interpreter",
    "https://overpass.kumi.systems/api/interpreter",
)

MAX_LAT = 90.0
MAX_LON = 180.0

NON_PEDESTRIAN_HIGHWAYS = frozenset({
    "motorway",
    "motorway_link",
    "trunk",
    "trunk_link",
})

NON_PATH_FEATURE_KEYS = frozenset({
    "leisure",
    "natural",
    "landuse",
    "sport",
    "amenity",
    "building",
})

ROUGH_SURFACES = frozenset({
    "cobblestone",
    "unhewn_cobblestone",
    "sett",
    "gravel",
    "pebblestone",
    "dirt",
    "earth",
    "mud",
    "sand",
    "grass",
    "ground",
    "unpaved",
    "rock",
    "woodchips",
})

ROUGH_SMOOTHNESS = frozenset({
    "bad",
    "very_bad",
    "horrible",
    "very_horrible",
    "impassable",
})


@dataclass(frozen=True)
class BBox:
    south: float
    west: float
    north: float
    east: float

    def __post_init__(self) -> None:
        if not (-MAX_LAT <= self.south < self.north <= MAX_LAT):
            raise ValueError(f"invalid latitude range: {self}")
        if not (-MAX_LON <= self.west < self.east <= MAX_LON):
            raise ValueError(f"invalid longitude range: {self}")

    def contains(self, lat: float, lon: float) -> bool:
        return self.south <= lat <= self.north and self.west <= lon <= self.east

    def as_overpass_str(self) -> str:
        return f"{self.south},{self.west},{self.north},{self.east}"

    def to_geojson_bbox(self) -> list[float]:
        """Return RFC 7946 GeoJSON bbox [min_lng, min_lat, max_lng, max_lat]."""
        return [self.west, self.south, self.east, self.north]


CITY_BBOXES: Mapping[str, BBox] = {
    "fremont": BBox(south=37.454, west=-122.067, north=37.606, east=-121.869),
}


@dataclass(frozen=True)
class Barrier:
    osm_id: int
    osm_type: str
    osm_ref: str
    source: str
    barrier_type: str
    reasons: tuple[str, ...]
    lat: float
    lon: float
    tags: Mapping[str, str]

    def __post_init__(self) -> None:
        if self.source != SOURCE_NAME:
            raise ValueError(f"unexpected barrier source: {self.source}")
        if not (-MAX_LAT <= self.lat <= MAX_LAT and -MAX_LON <= self.lon <= MAX_LON):
            raise ValueError(f"{self.osm_ref} has invalid coordinates")
        if not self.reasons:
            raise ValueError(f"{self.osm_ref} must have at least one barrier reason")

    def to_feature(self, retrieved_iso: str) -> dict[str, Any]:
        """Serialize to the unified GeoJSON Feature schema shared with DC and Seattle."""
        date_str = str(self.tags.get("check_date") or "").strip() or retrieved_iso
        return {
            "type": "Feature",
            "geometry": {
                "type": "Point",
                "coordinates": [
                    round(self.lon, COORD_DECIMALS),
                    round(self.lat, COORD_DECIMALS),
                ],
            },
            "properties": {
                "id": self.osm_ref,
                "label_id": self.osm_ref,
                "barrier_type": self.barrier_type,
                "severity": None,
                "date": date_str,
                "source": self.source,
                "license": LICENSE_SPDX,
                "modeled": True,
                "reasons": list(self.reasons),
            },
        }


def _is_pedestrian_surface_candidate(tags: Mapping[str, str]) -> bool:
    highway = tags.get("highway")
    if highway is not None:
        return highway not in NON_PEDESTRIAN_HIGHWAYS
    if any(k in tags for k in ("footway", "sidewalk", "foot")):
        return True
    return not any(k in tags for k in NON_PATH_FEATURE_KEYS)


def classify_tags(tags: Mapping[str, str]) -> tuple[str, tuple[str, ...]] | None:
    """Return (primary_barrier_type, matched_reasons) or None when not a barrier."""
    matches: list[tuple[str, str]] = []
    highway = tags.get("highway")

    if tags.get("kerb") == "raised":
        matches.append(("missing_curb_ramp", "kerb=raised"))

    if highway == "steps":
        matches.append(("steep_slope", "highway=steps"))

    if highway not in NON_PEDESTRIAN_HIGHWAYS:
        if tags.get("sidewalk") == "no":
            matches.append(("no_sidewalk", "sidewalk=no"))
        elif tags.get("sidewalk:both") == "no":
            matches.append(("no_sidewalk", "sidewalk:both=no"))

    if tags.get("wheelchair") == "no":
        matches.append(("obstruction", "wheelchair=no"))

    if _is_pedestrian_surface_candidate(tags):
        surface = tags.get("surface", "").strip().lower()
        if surface in ROUGH_SURFACES:
            matches.append(("surface_problem", f"surface={surface}"))
        smoothness = tags.get("smoothness", "").strip().lower()
        if smoothness in ROUGH_SMOOTHNESS:
            matches.append(("surface_problem", f"smoothness={smoothness}"))

    if not matches:
        return None
    primary_type = matches[0][0]
    reasons = tuple(reason for _, reason in matches)
    return primary_type, reasons


def _extract_coords(
    element: Mapping[str, Any], node_lookup: Mapping[int, Mapping[str, Any]]
) -> tuple[float, float] | None:
    if "lat" in element and "lon" in element:
        return float(element["lat"]), float(element["lon"])
    center = element.get("center")
    if isinstance(center, Mapping) and "lat" in center and "lon" in center:
        return float(center["lat"]), float(center["lon"])
    node_ids = element.get("nodes")
    if isinstance(node_ids, list):
        pts = [node_lookup[n] for n in node_ids if n in node_lookup]
        if pts:
            lat = sum(float(p["lat"]) for p in pts) / len(pts)
            lon = sum(float(p["lon"]) for p in pts) / len(pts)
            return lat, lon
    return None


def deduplicate_barriers(
    barriers: Sequence[Barrier],
    radius_m: float = DEDUP_RADIUS_METERS,
) -> tuple[Barrier, ...]:
    """Drop spatial duplicates within radius_m, preserving deterministic OSM order."""
    if radius_m <= 0:
        return tuple(barriers)
    grid: dict[tuple[int, int], list[tuple[float, float]]] = {}
    kept: list[Barrier] = []
    for barrier in barriers:
        lat = round(barrier.lat, COORD_DECIMALS)
        lon = round(barrier.lon, COORD_DECIMALS)
        cx = int(math.floor(lat / GRID_CELL_DEGREES))
        cy = int(math.floor(lon / GRID_CELL_DEGREES))
        is_duplicate = False
        for dx in (-1, 0, 1):
            for dy in (-1, 0, 1):
                for prev_lat, prev_lon in grid.get((cx + dx, cy + dy), ()):
                    if haversine_meters(lat, lon, prev_lat, prev_lon) < radius_m:
                        is_duplicate = True
                        break
                if is_duplicate:
                    break
            if is_duplicate:
                break
        if not is_duplicate:
            kept.append(barrier)
            grid.setdefault((cx, cy), []).append((lat, lon))
    return tuple(kept)


def extract_barriers(
    elements: Iterable[Mapping[str, Any]],
    bbox: BBox | None = None,
    *,
    dedup_radius_m: float = DEDUP_RADIUS_METERS,
) -> tuple[Barrier, ...]:
    """Extract inferred barriers from raw OSM/Overpass JSON elements."""
    items = list(elements)
    node_lookup = {
        int(e["id"]): e
        for e in items
        if e.get("type") == "node" and "lat" in e and "lon" in e
    }
    found: dict[tuple[str, int], Barrier] = {}
    for element in items:
        osm_type = element.get("type")
        if osm_type not in {"node", "way"}:
            continue
        raw_tags = element.get("tags")
        if not isinstance(raw_tags, Mapping) or not raw_tags:
            continue
        tags = {str(k): str(v) for k, v in raw_tags.items()}
        classified = classify_tags(tags)
        if classified is None:
            continue
        coords = _extract_coords(element, node_lookup)
        if coords is None:
            continue
        lat = round(coords[0], COORD_DECIMALS)
        lon = round(coords[1], COORD_DECIMALS)
        if bbox is not None and not bbox.contains(lat, lon):
            continue
        osm_id = int(element["id"])
        barrier_type, reasons = classified
        found[(osm_type, osm_id)] = Barrier(
            osm_id=osm_id,
            osm_type=osm_type,
            osm_ref=f"{osm_type}/{osm_id}",
            source=SOURCE_NAME,
            barrier_type=barrier_type,
            reasons=reasons,
            lat=lat,
            lon=lon,
            tags=tags,
        )
    ordered = tuple(found[key] for key in sorted(found, key=lambda k: (k[0], k[1])))
    return deduplicate_barriers(ordered, radius_m=dedup_radius_m)


def build_overpass_query(bbox: BBox) -> str:
    """Build an Overpass QL query for all barrier-related OSM tags inside bbox."""
    b = bbox.as_overpass_str()
    surface_re = "|".join(sorted(ROUGH_SURFACES))
    smooth_re = "|".join(sorted(ROUGH_SMOOTHNESS))
    return (
        f"[out:json][timeout:90];\n"
        f"(\n"
        f'  node["kerb"="raised"]({b});\n'
        f'  way["kerb"="raised"]({b});\n'
        f'  way["highway"="steps"]({b});\n'
        f'  way["highway"]["sidewalk"="no"]({b});\n'
        f'  way["highway"]["sidewalk:both"="no"]({b});\n'
        f'  node["wheelchair"="no"]({b});\n'
        f'  way["wheelchair"="no"]({b});\n'
        f'  way["highway"]["surface"~"^({surface_re})$"]({b});\n'
        f'  way["highway"]["smoothness"~"^({smooth_re})$"]({b});\n'
        f");\n"
        f"out center tags;\n"
    )


def fetch_osm_elements(
    bbox: BBox, endpoints: tuple[str, ...] = OVERPASS_URLS
) -> list[dict[str, Any]]:
    """Query Overpass API for candidate barrier elements inside bbox."""
    query = build_overpass_query(bbox)
    payload = urlencode({"data": query}).encode("utf-8")
    errors: list[str] = []
    for url in endpoints:
        request = Request(
            url,
            data=payload,
            headers={
                "User-Agent": USER_AGENT,
                "Content-Type": "application/x-www-form-urlencoded",
            },
        )
        try:
            with urlopen(request, timeout=TIMEOUT_S) as response:
                data = json.load(response)
            elements = data.get("elements")
            if not isinstance(elements, list):
                raise ValueError(f"unexpected Overpass response from {url}")
            return elements
        except (OSError, ValueError) as exc:
            errors.append(f"{url}: {exc}")
    raise RuntimeError("Overpass fetch failed: " + "; ".join(errors))


def build_payload(
    city: str,
    bbox: BBox,
    barriers: tuple[Barrier, ...],
    retrieved_at: datetime | None = None,
) -> dict[str, Any]:
    """Assemble unified GeoJSON FeatureCollection for a city's inferred OSM barriers."""
    ts = retrieved_at or datetime.now(timezone.utc)
    retrieved_iso = ts.strftime("%Y-%m-%dT%H:%M:%SZ")
    deduped = deduplicate_barriers(barriers)
    by_type = Counter(b.barrier_type for b in deduped)
    by_reason = Counter(reason for b in deduped for reason in b.reasons)
    features = [b.to_feature(retrieved_iso) for b in deduped]
    return {
        "type": "FeatureCollection",
        "schema_version": SCHEMA_VERSION,
        "city": city,
        "source": SOURCE_NAME,
        "source_name": SOURCE_LABEL,
        "source_url": SOURCE_URL,
        "license": LICENSE_SPDX,
        "license_url": LICENSE_URL,
        "modeled": True,
        "note": (
            "Inferred from OpenStreetMap tags as a fallback for cities without "
            "an official barrier dataset. Modeled/estimated; not field-verified."
        ),
        "bbox": bbox.to_geojson_bbox(),
        "retrieved_at": retrieved_iso,
        "count": len(features),
        "counts": {
            "total": len(features),
            "by_barrier_type": dict(sorted(by_type.items())),
            "by_reason": dict(sorted(by_reason.items())),
        },
        "features": features,
    }


def run_for_city(city: str, output_path: Path, bbox: BBox | None = None) -> dict[str, Any]:
    """Fetch OSM barrier fallback data for city and write GeoJSON to output_path."""
    city_key = city.strip().lower()
    resolved_bbox = bbox or CITY_BBOXES.get(city_key)
    if resolved_bbox is None:
        raise ValueError(
            f"unknown city {city!r}; pass --bbox or choose from {sorted(CITY_BBOXES)}"
        )
    elements = fetch_osm_elements(resolved_bbox)
    barriers = extract_barriers(elements, bbox=resolved_bbox)
    payload = build_payload(city=city_key, bbox=resolved_bbox, barriers=barriers)
    output_path.parent.mkdir(parents=True, exist_ok=True)
    output_path.write_text(serialize_feature_collection(payload), encoding="utf-8")
    return payload


def _parse_bbox(raw: str) -> BBox:
    parts = [float(p.strip()) for p in raw.split(",")]
    if len(parts) != 4:
        raise argparse.ArgumentTypeError("bbox must be south,west,north,east")
    return BBox(*parts)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="Infer pedestrian barriers from OSM tags for cities without a dataset."
    )
    parser.add_argument("--city", default="fremont", help="City name (default: fremont)")
    parser.add_argument(
        "--bbox",
        type=_parse_bbox,
        default=None,
        help="Optional bounding box: south,west,north,east",
    )
    parser.add_argument(
        "--output",
        type=Path,
        default=None,
        help="Output JSON path (default: data/barriers/<city>.json)",
    )
    args = parser.parse_args(argv)
    city_key = args.city.strip().lower()
    out = args.output or Path("data/barriers") / f"{city_key}.json"
    payload = run_for_city(city_key, out, bbox=args.bbox)
    print(f"Wrote {payload['count']} osm_inferred barriers for {city_key} to {out}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
