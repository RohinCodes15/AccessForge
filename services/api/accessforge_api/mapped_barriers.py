"""Adds the barriers on a city's own map to its street network, so plans can repair them.

Same records as the website's map (apps/web/scripts/build-city-data.mjs): Project Sidewalk
labels of a real barrier that its validators did not reject. Only labels rated BLOCKING_SEVERITY
or higher block a route, the rule load_pilot_network applies to reports. Construction and parked
cars are temporary, so no plan repairs them. Records without a rating
(every missing sidewalk, and all of Fremont's OpenStreetMap tags) stay on the map only; the raised
curbs and stairs among those tags are already part of the network.
"""

import json
from collections.abc import Iterator
from dataclasses import replace
from itertools import pairwise
from math import cos, hypot, radians
from pathlib import Path

from accessforge_engine.contract import Barrier
from accessforge_engine.repair_pricing import price_repair

from .barriers import (
    BARRIERS_RELATIVE_PATH,
    DEFAULT_BARRIERS_DIR,
    CityBarrier,
    _discover_city_files,
    _extract_records,
    _parse_barrier,
)
from .pilot_network import (
    BLOCKING_SEVERITY,
    EQUITY_RADIUS_M,
    MAX_BARRIER_LINK_M,
    PilotNetwork,
)

# "CurbRamp" marks a ramp that exists, and "Other" says nothing usable.
BARRIER_LABELS = frozenset({"NoCurbRamp", "Obstacle", "SurfaceProblem", "NoSidewalk"})
# shortcut: a bundled network keeps only these broad kinds, so hospitals and colleges count too;
# store the ingest pipeline's equity_anchor with each destination to count clinics and schools only.
PRIORITY_CATEGORIES = frozenset({"education", "healthcare", "transit"})
METERS_PER_DEGREE = 111_320.0
# Nobody from this project checked these on site, so routes call them unverified.
PRESENCE_PROB = 0.5
# Gone before a repair crew could arrive, so there is nothing to build.
TEMPORARY_TAGS = frozenset({"construction", "parked car"})

Point = tuple[float, float]
Line = tuple[float, float, float, float]


def _blocking(slug: str) -> Iterator[tuple[CityBarrier, list[str]]]:
    folder = DEFAULT_BARRIERS_DIR
    if not folder.is_dir():
        folder = Path.cwd() / BARRIERS_RELATIVE_PATH
    for path in _discover_city_files(folder, slug):
        records = _extract_records(
            json.loads(path.read_text(encoding="utf-8")), "project_sidewalk"
        )
        for index, (record, source) in enumerate(records):
            raw = record.get("tags")
            tags = [str(tag) for tag in raw] if isinstance(raw, list) else []
            if (
                record.get("label_type") not in BARRIER_LABELS
                or record.get("correct") is False
                or TEMPORARY_TAGS.intersection(tags)
            ):
                continue
            barrier = _parse_barrier(record, source, index)
            if barrier and (barrier.severity or 0) >= BLOCKING_SEVERITY:
                yield barrier, tags


def _link(
    row: CityBarrier, segments: list[tuple[str, Line]], scale: Point
) -> str | None:
    """The street segment nearest to a barrier, or None beyond the link distance."""
    x, y = row.lon * scale[0], row.lat * scale[1]
    best, nearest = MAX_BARRIER_LINK_M, None
    for edge_id, (ax, ay, dx, dy) in segments:
        squared = dx * dx + dy * dy
        share = ((x - ax) * dx + (y - ay) * dy) / squared if squared else 0.0
        share = min(1.0, max(0.0, share))
        away = hypot(ax + share * dx - x, ay + share * dy - y)
        if away <= best:
            best, nearest = away, edge_id
    return nearest


def _segments(pilot: PilotNetwork, scale: Point) -> list[tuple[str, Line]]:
    """Every straight piece of every street, in metres: where it starts and how far it runs."""
    pieces = []
    for edge_id, shape in pilot.edge_geojson.items():
        line = [
            (lon * scale[0], lat * scale[1])
            for lon, lat in json.loads(shape)["coordinates"]
        ]
        pieces += [
            (edge_id, (ax, ay, bx - ax, by - ay))
            for (ax, ay), (bx, by) in pairwise(line)
        ]
    return pieces


def with_mapped_barriers(pilot: PilotNetwork, slug: str) -> PilotNetwork:
    found = tuple(_blocking(slug))
    if not found:
        return pilot
    rows = tuple(row for row, _ in found)
    tags = {f"map:{row.id}": row_tags for row, row_tags in found}
    latitude = next(iter(pilot.coordinates.values()))[1]
    scale = (METERS_PER_DEGREE * cos(radians(latitude)), METERS_PER_DEGREE)
    segments = _segments(pilot, scale)
    anchors = [
        pilot.coordinates[item.node_id]
        for item in pilot.network.instance.destinations
        if item.category in PRIORITY_CATEGORIES
    ]
    near_anchor = {
        f"repair:map:{row.id}"
        for row in rows
        if any(
            hypot((row.lon - lon) * scale[0], (row.lat - lat) * scale[1])
            <= EQUITY_RADIUS_M
            for lon, lat in anchors
        )
    }
    linked = tuple(
        Barrier(
            f"map:{row.id}",
            edge_id,
            None,
            row.barrier_type.value,
            row.severity or BLOCKING_SEVERITY,
            PRESENCE_PROB,
        )
        for row in rows
        if (edge_id := _link(row, segments, scale)) is not None
    )
    prices = tuple(price_repair(barrier, tags[barrier.id]) for barrier in linked)
    instance = pilot.network.instance
    return replace(
        pilot,
        network=replace(
            pilot.network,
            instance=replace(
                instance,
                barriers=(*instance.barriers, *linked),
                repairs=(*instance.repairs, *(price.repair for price in prices)),
            ),
        ),
        priority_repair_ids=pilot.priority_repair_ids
        | (near_anchor & {price.repair.id for price in prices}),
        cost_sources={
            **pilot.cost_sources,
            **{price.repair.id: price.sources for price in prices},
        },
    )
