"""Fetch and save Project Sidewalk overallStats for DC and Seattle."""

from __future__ import annotations

import argparse
import json
from collections.abc import Mapping, Sequence
from dataclasses import dataclass
from pathlib import Path
from typing import Any
from urllib.request import Request, urlopen

DEFAULT_TIMEOUT_SECONDS = 30.0
DEFAULT_OUTPUT_DIR = Path(__file__).resolve().parent / "data"
USER_AGENT = "AccessForge-AI/0.1 (Project Sidewalk overallStats check)"
REQUIRED_STAT_KEYS: tuple[str, ...] = ("launch_date", "km_explored", "labels")
LICENSE_SPDX = "CC0-1.0"
LICENSE_URL = "https://creativecommons.org/publicdomain/zero/1.0/"


@dataclass(frozen=True)
class CityConfig:
    """Configuration for a Project Sidewalk city deployment."""

    slug: str
    name: str
    url: str


CITIES: tuple[CityConfig, ...] = (
    CityConfig(
        slug="dc",
        name="Washington, DC",
        url="https://sidewalk-dc.cs.washington.edu/v3/api/overallStats?filetype=json",
    ),
    CityConfig(
        slug="seattle",
        name="Seattle",
        url="https://sidewalk-sea.cs.washington.edu/v3/api/overallStats?filetype=json",
    ),
)


def validate_stats_payload(payload: object, city_name: str) -> dict[str, Any]:
    """Validate that the decoded JSON payload has the expected overallStats shape."""
    if not isinstance(payload, dict):
        raise ValueError(f"Expected JSON object for {city_name}, got {type(payload).__name__}")
    missing = [key for key in REQUIRED_STAT_KEYS if key not in payload]
    if missing:
        raise ValueError(f"Missing required keys for {city_name}: {', '.join(missing)}")
    return dict(payload)


def fetch_city_stats(
    city: CityConfig,
    timeout_seconds: float = DEFAULT_TIMEOUT_SECONDS,
) -> dict[str, Any]:
    """Fetch and validate overallStats JSON for a single Project Sidewalk city."""
    request = Request(city.url, headers={"User-Agent": USER_AGENT, "Accept": "application/json"})
    with urlopen(request, timeout=timeout_seconds) as response:
        raw_bytes = response.read()
    payload = json.loads(raw_bytes.decode("utf-8"))
    return validate_stats_payload(payload, city.name)


def save_city_stats(
    city: CityConfig,
    stats: Mapping[str, Any],
    output_dir: Path,
) -> Path:
    """Save validated overallStats JSON with source and CC0 license provenance."""
    output_dir.mkdir(parents=True, exist_ok=True)
    output_path = output_dir / f"{city.slug}_overall_stats.json"
    enriched = {
        **dict(stats),
        "source": f"Project Sidewalk ({city.name})",
        "source_url": city.url,
        "license": LICENSE_SPDX,
        "license_url": LICENSE_URL,
    }
    serialized = json.dumps(enriched, indent=2, sort_keys=True) + "\n"
    output_path.write_text(serialized, encoding="utf-8")
    return output_path


def run(
    output_dir: Path = DEFAULT_OUTPUT_DIR,
    cities: Sequence[CityConfig] = CITIES,
    timeout_seconds: float = DEFAULT_TIMEOUT_SECONDS,
) -> dict[str, Path]:
    """Fetch and save overallStats for all configured cities."""
    saved_paths: dict[str, Path] = {}
    for city in cities:
        stats = fetch_city_stats(city, timeout_seconds=timeout_seconds)
        saved_paths[city.slug] = save_city_stats(city, stats, output_dir)
    return saved_paths


def parse_args(argv: Sequence[str] | None = None) -> argparse.Namespace:
    """Parse command-line arguments."""
    parser = argparse.ArgumentParser(
        description="Fetch and save Project Sidewalk overallStats for DC and Seattle.",
    )
    parser.add_argument(
        "--output-dir",
        type=Path,
        default=DEFAULT_OUTPUT_DIR,
        help="Directory where JSON files will be saved.",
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
        print(f"Saved {slug} overallStats to {path}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
