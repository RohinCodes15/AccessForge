"""OSM tag-based barrier fallback for cities without an official barrier dataset.

Flags OpenStreetMap elements tagged with kerb=raised, highway=steps, sidewalk=no,
wheelchair=no, or rough pedestrian surfaces as inferred barriers with
source="osm_inferred" and their original OSM element ID.
"""

from __future__ import annotations

import argparse
import json
from collections import Counter
from collections.abc import Iterable, Mapping
from dataclasses import dataclass
from datetime import UTC, datetime
from pathlib import Path
from typing import Any
from urllib.parse import urlencode
from urllib.request import Request, urlopen

SCHEMA_VERSION = "1.0.0"
SOURCE_NAME = "osm_inferred"
USER_AGENT = "AccessForge-barriers/0.1 (OSM barrier fallback pipeline)"
TIMEOUT_S = 120

OVERPASS_URLS: tuple[str, ...] = (
    "https://overpass-api.de/api/interpreter",
    "https://overpass.kumi.systems/api/interpreter",
)

MAX_LAT = 90.0
MAX_LON = 180.0

NON_PEDESTRIAN_HIGHWAYS = frozenset(
    {
        "motorway",
        "motorway_link",
        "trunk",
        "trunk_link",
    }
)

NON_PATH_FEATURE_KEYS = frozenset(
    {
        "leisure",
        "natural",
        "landuse",
        "sport",
        "amenity",
        "building",
    }
)

ROUGH_SURFACES = frozenset(
    {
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
    }
)

ROUGH_SMOOTHNESS = frozenset(
    {
        "bad",
        "very_bad",
        "horrible",
        "very_horrible",
        "impassable",
    }
)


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

    def to_dict(self) -> dict[str, float]:
        return {
            "south": self.south,
            "west": self.west,
            "north": self.north,
            "east": self.east,
        }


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

    def to_dict(self) -> dict[str, Any]:
        return {
            "osm_id": self.osm_id,
            "osm_type": self.osm_type,
            "osm_ref": self.osm_ref,
            "source": self.source,
            "barrier_type": self.barrier_type,
            "reasons": list(self.reasons),
            "lat": round(self.lat, 7),
            "lon": round(self.lon, 7),
            "tags": dict(sorted(self.tags.items())),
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


def extract_barriers(
    elements: Iterable[Mapping[str, Any]], bbox: BBox | None = None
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
        lat, lon = coords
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
    return tuple(found[key] for key in sorted(found, key=lambda k: (k[0], k[1])))


def build_overpass_query(bbox: BBox, *, query_timeout: int = 90) -> str:
    """Build an Overpass QL query for all barrier-related OSM tags inside bbox."""
    b = bbox.as_overpass_str()
    surface_re = "|".join(sorted(ROUGH_SURFACES))
    smooth_re = "|".join(sorted(ROUGH_SMOOTHNESS))
    return (
        f"[out:json][timeout:{query_timeout}];\n"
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
        f"out body center;\n"
    )


def fetch_osm_elements(
    bbox: BBox,
    endpoints: tuple[str, ...] = OVERPASS_URLS,
    *,
    timeout: int = TIMEOUT_S,
    query_timeout: int = 90,
) -> list[dict[str, Any]]:
    """Query Overpass API for candidate barrier elements inside bbox."""
    query = build_overpass_query(bbox, query_timeout=query_timeout)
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
            with urlopen(request, timeout=timeout) as response:
                data = json.load(response)
            if not isinstance(data, dict) or data.get("remark"):
                raise ValueError(f"incomplete Overpass response from {url}")
            elements = data.get("elements")
            if not isinstance(elements, list):
                raise TypeError(f"unexpected Overpass response from {url}")
            return elements
        except (OSError, TypeError, ValueError) as exc:
            errors.append(f"{url}: {exc}")
    raise RuntimeError("Overpass fetch failed: " + "; ".join(errors))


def build_payload(
    city: str,
    bbox: BBox,
    barriers: tuple[Barrier, ...],
    retrieved_at: datetime | None = None,
) -> dict[str, Any]:
    """Assemble the serialized JSON report for a city's inferred OSM barriers."""
    ts = retrieved_at or datetime.now(UTC)
    by_type = Counter(b.barrier_type for b in barriers)
    by_reason = Counter(reason for b in barriers for reason in b.reasons)
    return {
        "schema_version": SCHEMA_VERSION,
        "city": city,
        "source": SOURCE_NAME,
        "note": (
            "Inferred from OpenStreetMap tags as a fallback for cities without "
            "an official barrier dataset. Modeled/estimated; not field-verified."
        ),
        "bbox": bbox.to_dict(),
        "retrieved_at": ts.strftime("%Y-%m-%dT%H:%M:%SZ"),
        "counts": {
            "total": len(barriers),
            "by_barrier_type": dict(sorted(by_type.items())),
            "by_reason": dict(sorted(by_reason.items())),
        },
        "barriers": [b.to_dict() for b in barriers],
    }


def run_for_city(
    city: str, output_path: Path, bbox: BBox | None = None
) -> dict[str, Any]:
    """Fetch OSM barrier fallback data for city and write JSON to output_path."""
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
    output_path.write_text(json.dumps(payload, indent=2) + "\n", encoding="utf-8")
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
    parser.add_argument(
        "--city", default="fremont", help="City name (default: fremont)"
    )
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
    print(
        f"Wrote {payload['counts']['total']} osm_inferred barriers for {city_key} to {out}"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
