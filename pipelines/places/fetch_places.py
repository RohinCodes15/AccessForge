"""Fetch clinics, schools, libraries, and transit stops from OpenStreetMap per city."""

from __future__ import annotations

import argparse
import json
from collections import Counter
from collections.abc import Iterable, Mapping, Sequence
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path
from typing import Any
from urllib.parse import urlencode
from urllib.request import Request, urlopen

from pipelines.barriers.import_barriers import CITY_AREAS, COORD_DECIMALS, BoundingBox

SCHEMA_VERSION = "1.0.0"
SOURCE_KEY = "openstreetmap"
LICENSE_SPDX = "ODbL-1.0"
LICENSE_URL = "https://opendatacommons.org/licenses/odbl/1-0/"
ATTRIBUTION = "© OpenStreetMap contributors"
USER_AGENT = "AccessForge-AI/0.2 (OSM places pipeline)"
TIMEOUT_SECONDS = 90.0
DEFAULT_OUTPUT_DIR = Path(__file__).resolve().parents[2] / "data" / "places"

OVERPASS_URLS: tuple[str, ...] = (
    "https://overpass-api.de/api/interpreter",
    "https://overpass.private.coffee/api/interpreter",
    "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
    "https://lz4.overpass-api.de/api/interpreter",
    "https://z.overpass-api.de/api/interpreter",
)

CLINIC_AMENITIES = frozenset({"clinic", "hospital", "doctors"})
CLINIC_HEALTHCARE = frozenset({"clinic", "hospital", "doctor"})
TRANSIT_PUBLIC_TRANSPORT = frozenset({"platform", "stop_position", "station"})
TRANSIT_RAILWAY = frozenset({"station", "subway_entrance", "tram_stop", "halt"})


@dataclass(frozen=True)
class CityPlacesConfig:
    """Configuration for a city's demo area bounding box."""

    slug: str
    name: str
    bbox: BoundingBox


def _build_city_configs() -> dict[str, CityPlacesConfig]:
    configs: dict[str, CityPlacesConfig] = {
        area.slug: CityPlacesConfig(slug=area.slug, name=area.name, bbox=area.bbox)
        for area in CITY_AREAS
    }
    # Downtown Fremont demo area covering Washington Health, Fremont BART,
    # Fremont Main Library, and Washington High School.
    configs["fremont"] = CityPlacesConfig(
        slug="fremont",
        name="Fremont, CA",
        bbox=BoundingBox(min_lng=-122.005, min_lat=37.545, max_lng=-121.965, max_lat=37.565),
    )
    return configs


CITY_PLACES_CONFIGS: Mapping[str, CityPlacesConfig] = _build_city_configs()


@dataclass(frozen=True)
class OsmPlace:
    """Normalized OpenStreetMap destination place with OSM ID and ODbL license."""

    id: str
    osm_id: int
    osm_type: str
    category: str
    name: str
    lat: float
    lon: float

    def to_dict(self) -> dict[str, Any]:
        return {
            "id": self.id,
            "osm_id": self.osm_id,
            "osm_type": self.osm_type,
            "category": self.category,
            "name": self.name,
            "lat": round(self.lat, COORD_DECIMALS),
            "lon": round(self.lon, COORD_DECIMALS),
            "source": SOURCE_KEY,
            "license": LICENSE_SPDX,
        }


def classify_place_tags(tags: Mapping[str, str]) -> str | None:
    """Classify OSM tags into clinic, school, library, transit_stop, or None."""
    amenity = tags.get("amenity", "").strip().lower()
    healthcare = tags.get("healthcare", "").strip().lower()
    highway = tags.get("highway", "").strip().lower()
    public_transport = tags.get("public_transport", "").strip().lower()
    railway = tags.get("railway", "").strip().lower()

    if amenity in CLINIC_AMENITIES or healthcare in CLINIC_HEALTHCARE:
        return "clinic"
    if amenity == "school":
        return "school"
    if amenity == "library":
        return "library"
    if (
        highway == "bus_stop"
        or public_transport in TRANSIT_PUBLIC_TRANSPORT
        or railway in TRANSIT_RAILWAY
    ):
        return "transit_stop"
    return None


def _extract_coords(element: Mapping[str, Any]) -> tuple[float, float] | None:
    if "lat" in element and "lon" in element:
        return float(element["lat"]), float(element["lon"])
    center = element.get("center")
    if isinstance(center, Mapping) and "lat" in center and "lon" in center:
        return float(center["lat"]), float(center["lon"])
    return None


def extract_places(
    elements: Iterable[Mapping[str, Any]],
    bbox: BoundingBox,
) -> tuple[OsmPlace, ...]:
    """Extract and deduplicate clinics, schools, libraries, and transit stops inside bbox."""
    found: dict[tuple[str, int], OsmPlace] = {}
    for element in elements:
        osm_type = str(element.get("type", "")).strip()
        if osm_type not in {"node", "way", "relation"}:
            continue
        raw_tags = element.get("tags")
        if not isinstance(raw_tags, Mapping) or not raw_tags:
            continue
        tags = {str(k): str(v) for k, v in raw_tags.items()}
        category = classify_place_tags(tags)
        if category is None:
            continue
        coords = _extract_coords(element)
        if coords is None:
            continue
        lat = round(coords[0], COORD_DECIMALS)
        lon = round(coords[1], COORD_DECIMALS)
        if not bbox.contains(lon, lat):
            continue
        osm_id = int(element["id"])
        name = tags.get("name", "").strip() or f"Unnamed {category.replace('_', ' ')}"
        found[(osm_type, osm_id)] = OsmPlace(
            id=f"{osm_type}/{osm_id}",
            osm_id=osm_id,
            osm_type=osm_type,
            category=category,
            name=name,
            lat=lat,
            lon=lon,
        )
    return tuple(found[key] for key in sorted(found, key=lambda k: (k[0], k[1])))


def build_overpass_query(bbox: BoundingBox) -> str:
    """Build Overpass QL query for clinics, schools, libraries, and transit stops."""
    b = f"{bbox.min_lat},{bbox.min_lng},{bbox.max_lat},{bbox.max_lng}"
    return (
        f"[out:json][timeout:60];\n"
        f"(\n"
        f'  nwr["amenity"~"^(clinic|hospital|doctors|school|library)$"]({b});\n'
        f'  nwr["healthcare"~"^(clinic|hospital|doctor)$"]({b});\n'
        f'  node["highway"="bus_stop"]({b});\n'
        f'  nwr["public_transport"~"^(platform|stop_position|station)$"]({b});\n'
        f'  nwr["railway"~"^(station|subway_entrance|tram_stop|halt)$"]({b});\n'
        f");\n"
        f"out center tags;\n"
    )


def fetch_osm_places(
    bbox: BoundingBox,
    endpoints: Sequence[str] = OVERPASS_URLS,
    timeout_seconds: float = TIMEOUT_SECONDS,
) -> list[dict[str, Any]]:
    """Fetch raw Overpass elements for a city's demo area bounding box."""
    query = build_overpass_query(bbox)
    body = urlencode({"data": query}).encode("utf-8")
    errors: list[str] = []
    for url in endpoints:
        req = Request(
            url,
            data=body,
            headers={
                "User-Agent": USER_AGENT,
                "Content-Type": "application/x-www-form-urlencoded",
            },
        )
        try:
            with urlopen(req, timeout=timeout_seconds) as resp:
                data = json.loads(resp.read().decode("utf-8"))
            elements = data.get("elements")
            if not isinstance(elements, list):
                raise ValueError(f"unexpected Overpass response from {url}")
            return elements
        except (OSError, ValueError) as exc:
            errors.append(f"{url}: {exc}")
    raise RuntimeError("Overpass places fetch failed: " + "; ".join(errors))


def build_places_payload(
    config: CityPlacesConfig,
    places: Sequence[OsmPlace],
    *,
    retrieved_at: datetime | None = None,
) -> dict[str, Any]:
    """Assemble JSON payload with ODbL license, OSM attribution, and category counts."""
    ts = retrieved_at or datetime.now(timezone.utc)
    by_category = Counter(place.category for place in places)
    return {
        "schema_version": SCHEMA_VERSION,
        "city": config.slug,
        "city_name": config.name,
        "source": SOURCE_KEY,
        "license": LICENSE_SPDX,
        "license_url": LICENSE_URL,
        "attribution": ATTRIBUTION,
        "bbox": config.bbox.to_list(),
        "retrieved_at": ts.strftime("%Y-%m-%dT%H:%M:%SZ"),
        "count": len(places),
        "counts_by_category": dict(sorted(by_category.items())),
        "places": [place.to_dict() for place in places],
    }


def serialize_places_payload(payload: Mapping[str, Any]) -> str:
    """Serialize compactly (one place per line) for fast loading and clean diffs."""
    header = {k: v for k, v in payload.items() if k != "places"}
    lines = ["{"]
    for key, value in header.items():
        lines.append(f"  {json.dumps(key)}: {json.dumps(value, separators=(',', ':'))},")
    places = payload.get("places", [])
    if not places:
        lines.append('  "places": []')
    else:
        lines.append('  "places": [')
        last = len(places) - 1
        for idx, item in enumerate(places):
            suffix = "," if idx < last else ""
            lines.append(f"    {json.dumps(item, separators=(',', ':'))}{suffix}")
        lines.append("  ]")
    lines.append("}")
    return "\n".join(lines) + "\n"


def run(
    cities: Sequence[str] = ("dc", "seattle", "fremont"),
    output_dir: Path = DEFAULT_OUTPUT_DIR,
) -> dict[str, Path]:
    """Fetch and save OpenStreetMap places for each configured city."""
    output_dir.mkdir(parents=True, exist_ok=True)
    saved: dict[str, Path] = {}
    for slug in cities:
        config = CITY_PLACES_CONFIGS[slug]
        elements = fetch_osm_places(config.bbox)
        places = extract_places(elements, config.bbox)
        payload = build_places_payload(config, places)
        out_path = output_dir / f"{slug}.json"
        out_path.write_text(serialize_places_payload(payload), encoding="utf-8")
        saved[slug] = out_path
    return saved


def parse_args(argv: Sequence[str] | None = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Save clinics, schools, libraries, and transit stops from OSM per city."
    )
    parser.add_argument(
        "--cities",
        nargs="+",
        default=["dc", "seattle", "fremont"],
        choices=sorted(CITY_PLACES_CONFIGS),
        help="City slugs to fetch.",
    )
    parser.add_argument(
        "--output-dir",
        type=Path,
        default=DEFAULT_OUTPUT_DIR,
        help="Output directory (default: data/places/).",
    )
    return parser.parse_args(argv)


def main(argv: Sequence[str] | None = None) -> int:
    args = parse_args(argv)
    saved = run(cities=args.cities, output_dir=args.output_dir)
    for slug, path in saved.items():
        data = json.loads(path.read_text(encoding="utf-8"))
        print(f"Saved {data['count']} {slug} places ({data['counts_by_category']}) to {path}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
