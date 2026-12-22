"""Import Project Sidewalk barriers for small DC and Seattle areas into data/barriers/."""

from __future__ import annotations

import argparse
import json
from collections.abc import Mapping, Sequence
from dataclasses import dataclass
from pathlib import Path
from typing import Any
from urllib.parse import urlencode
from urllib.request import Request, urlopen

DEFAULT_TIMEOUT_SECONDS = 30.0
DEFAULT_OUTPUT_DIR = Path(__file__).resolve().parents[2] / "data" / "barriers"
USER_AGENT = "AccessForge-AI/0.1 (Project Sidewalk barrier import)"
LICENSE_SPDX = "CC0-1.0"
LICENSE_URL = "https://creativecommons.org/publicdomain/zero/1.0/"
STRIPPED_PROPERTY_KEYS: frozenset[str] = frozenset({"user_id"})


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


CITY_AREAS: tuple[BarrierImportConfig, ...] = (
    BarrierImportConfig(
        slug="dc",
        name="Washington, DC",
        base_url="https://sidewalk-dc.cs.washington.edu",
        bbox=BoundingBox(min_lng=-77.044, min_lat=38.907, max_lng=-77.041, max_lat=38.909),
    ),
    BarrierImportConfig(
        slug="seattle",
        name="Seattle",
        base_url="https://sidewalk-sea.cs.washington.edu",
        bbox=BoundingBox(min_lng=-122.333, min_lat=47.612, max_lng=-122.330, max_lat=47.614),
    ),
)


def normalize_feature_collection(
    payload: object,
    config: BarrierImportConfig,
) -> dict[str, Any]:
    """Validate rawLabels GeoJSON and attach source and CC0 license metadata to each feature."""
    if not isinstance(payload, dict) or payload.get("type") != "FeatureCollection":
        raise ValueError(f"Expected GeoJSON FeatureCollection for {config.name}")

    raw_features = payload.get("features")
    if not isinstance(raw_features, list):
        raise ValueError(f"Expected features list for {config.name}")

    source_label = f"Project Sidewalk ({config.name})"
    source_url = config.request_url()
    normalized_features: list[dict[str, Any]] = []

    for feature in raw_features:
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
            or not all(isinstance(c, (int, float)) for c in coords)
        ):
            raise ValueError(f"Feature has invalid Point coordinates in {config.name}")
        lng, lat = float(coords[0]), float(coords[1])
        if not (-180.0 <= lng <= 180.0 and -90.0 <= lat <= 90.0):
            raise ValueError(f"Feature coordinates out of WGS84 range in {config.name}")

        # Exclude points outside the requested bounding box and validator-rejected labels.
        if not config.bbox.contains(lng, lat):
            continue
        if raw_props.get("correct") is False:
            continue

        cleaned_props = {
            k: v for k, v in raw_props.items() if k not in STRIPPED_PROPERTY_KEYS
        }
        cleaned_props["source"] = source_label
        cleaned_props["source_url"] = source_url
        cleaned_props["license"] = LICENSE_SPDX
        cleaned_props["license_url"] = LICENSE_URL

        normalized_features.append(
            {
                "type": "Feature",
                "geometry": geometry,
                "properties": cleaned_props,
            }
        )

    return {
        "type": "FeatureCollection",
        "source": source_label,
        "source_url": source_url,
        "license": LICENSE_SPDX,
        "license_url": LICENSE_URL,
        "bbox": config.bbox.to_list(),
        "features": normalized_features,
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


def save_city_barriers(
    config: BarrierImportConfig,
    feature_collection: Mapping[str, Any],
    output_dir: Path,
) -> Path:
    """Save normalized GeoJSON FeatureCollection to output_dir."""
    output_dir.mkdir(parents=True, exist_ok=True)
    output_path = output_dir / f"{config.slug}_barriers.geojson"
    serialized = json.dumps(feature_collection, indent=2, sort_keys=True) + "\n"
    output_path.write_text(serialized, encoding="utf-8")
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
        description="Import Project Sidewalk barriers for small DC and Seattle areas.",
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
        print(f"Saved {slug} barriers to {path}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
