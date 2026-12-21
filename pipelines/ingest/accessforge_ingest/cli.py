"""Fetch and load a pilot area: `accessforge-ingest fremont_bart` (DATABASE_URL from env)."""

import argparse
import json
import logging
import sys
from dataclasses import asdict
from datetime import UTC, datetime

from accessforge_api.config import Settings
from accessforge_api.database import make_engine

from . import census, connectivity, load, osm
from .areas import CANDIDATES, BBox

log = logging.getLogger("accessforge_ingest")

OSM_SOURCE = "osm"
BLOCKS_SOURCE = "census_2020_blocks"
PLACES_SOURCE = "cdc_places_2025"
CITY_AREAS = ("city:fremont", "city:dc", "city:seattle")


def sources(now: datetime) -> tuple[load.SourceRecord, ...]:
    day = now.date().isoformat()
    return (
        load.SourceRecord(
            OSM_SOURCE, "OpenStreetMap (API 0.6 map download)",
            "ODbL 1.0, © OpenStreetMap contributors", osm.OSM_MAP_URL, f"snapshot {day}", now,
        ),
        load.SourceRecord(
            BLOCKS_SOURCE, "US Census Bureau TIGERweb census blocks, 2020 Census POP100",
            "Public domain (US federal government work)", census.BLOCKS_URL, "2020 Census", now,
        ),
        load.SourceRecord(
            PLACES_SOURCE, "CDC PLACES, any disability among adults (modeled, tract)",
            "Public domain (CDC, data.cdc.gov)", census.PLACES_URL, "2025 release", now,
        ),
    )  # fmt: skip


def run(area: str, bbox: BBox | None = None) -> dict[str, object]:
    bbox = bbox if bbox is not None else CANDIDATES[area]
    settings = Settings()
    database_urls = {
        "city:dc": settings.dc_database_url,
        "city:seattle": settings.seattle_database_url,
    }
    if area in database_urls and database_urls[area] is None:
        raise ValueError(
            f"Set {area.removeprefix('city:').upper()}_DATABASE_URL for {area}."
        )
    now = datetime.now(UTC)
    network, report = connectivity.largest_component(osm.parse(osm.fetch(bbox), bbox))
    origins = census.fetch_origins(bbox)
    engine = make_engine(settings, database_url=database_urls.get(area))
    try:
        with engine.begin() as connection:
            summary = load.load(
                connection, sources(now), network, origins,
                OSM_SOURCE, BLOCKS_SOURCE, PLACES_SOURCE, bbox=bbox,
            )  # fmt: skip
    finally:
        engine.dispose()
    return {"area": area, "connectivity": asdict(report), "loaded": asdict(summary)}


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("area", choices=sorted((*CANDIDATES, *CITY_AREAS)))
    parser.add_argument(
        "--bbox", type=float, nargs=4, metavar=("SOUTH", "WEST", "NORTH", "EAST")
    )
    args = parser.parse_args(argv)
    if (args.area in CITY_AREAS) != (args.bbox is not None):
        parser.error(
            "--bbox is required for city datasets and only accepted for those datasets"
        )
    logging.basicConfig(level=logging.INFO)
    try:
        result = run(args.area, BBox(*args.bbox)) if args.bbox else run(args.area)
    except Exception:
        log.exception("ingest failed; nothing was committed")
        return 1
    sys.stdout.write(json.dumps(result, indent=2) + "\n")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
