"""Builds an engine instance from the ingested Fremont pilot network; no selection logic here.

Repair costs are modeled USD benchmarks with source provenance.
"""

from collections.abc import Mapping
from dataclasses import dataclass, field
from typing import Any

from accessforge_engine.contract import (
    Barrier,
    Destination,
    Edge,
    Node,
    Origin,
    ProblemInstance,
    Profile,
)
from accessforge_engine.repair_pricing import CostSource, price_repair
from accessforge_engine.synthetic import SyntheticNetwork
from sqlalchemy import Connection, Engine, text

from .schemas import BarrierType

# Metric projection for Fremont (AGENTS.md: compute lengths in EPSG:32610).
METRIC_SRID = 32610
# A barrier attaches to the nearest routable vertex within this distance, else it is left out.
MAX_BARRIER_LINK_M = 15.0
EQUITY_RADIUS_M = 200.0
# About a 10-minute walk. An assumption of the model, not a measured travel tolerance.
WALK_THRESHOLD_M = 800.0
# A planned repair has not happened yet, so the barrier still blocks the route
# (matches trip_network). Completed repairs await verification and are left out.
ACTIVE_STATES = ("unverified", "confirmed", "repair_planned")
# Barriers at or above this severity (1-5 scale) block wheelchair routes, whatever their type;
# milder ones stay on the map but do not change routes. A modeling assumption chosen by the
# maintainer on 2026-11-23, not a standard: point barriers can only be impassable or ignored.
BLOCKING_SEVERITY = 3
STEPS_TYPE = "steps"
STEPS_SEVERITY = 5
WHEELCHAIR_IMPASSABLE = frozenset({kind.value for kind in BarrierType} | {STEPS_TYPE})
ORIGIN_GROUP = "all"
# Equal weights: no measured profile mix exists for the pilot area.
PROFILES = (
    Profile(
        "wheelchair", 0.5, None, WHEELCHAIR_IMPASSABLE, {},
        WALK_THRESHOLD_M,
    ),
    Profile("pedestrian", 0.5, None, frozenset(), {}, WALK_THRESHOLD_M),
)  # fmt: skip

_ROUTABLE = "SELECT from_node FROM network_edge UNION SELECT to_node FROM network_edge"
_NODES = f"""
    SELECT n.id::text, ST_X(p), ST_Y(p), ST_X(n.geom), ST_Y(n.geom)
    FROM network_node n, ST_Transform(n.geom, :metric_srid) p
    WHERE n.id IN ({_ROUTABLE}) ORDER BY n.id
"""
_EDGES = """
    SELECT id::text, from_node::text, to_node::text, length_m, kind, ST_AsGeoJSON(geom, 9)
    FROM network_edge ORDER BY id
"""
_BARRIERS = f"""
    SELECT b.id::text, b.type, b.severity, b.presence_prob, near.id::text,
           EXISTS (
               SELECT 1 FROM destination d
               WHERE d.equity_anchor
                 AND ST_DWithin(d.geom::geography, l.geom::geography, :equity_radius)
           )
    FROM barrier b JOIN location l ON l.id = b.location_id
    CROSS JOIN LATERAL (
        SELECT n.id, n.geom FROM network_node n WHERE n.id IN ({_ROUTABLE})
        ORDER BY n.geom <-> l.geom LIMIT 1
    ) near
    WHERE b.state::text = ANY(:states)
      AND b.severity >= :min_severity
      AND ST_DWithin(near.geom::geography, l.geom::geography, {MAX_BARRIER_LINK_M})
    ORDER BY b.id
"""
_ORIGINS = "SELECT id, node_id::text, population FROM origin ORDER BY id"
_DESTINATIONS = "SELECT id::text, node_id::text, category, weight, name, equity_anchor FROM destination ORDER BY id"


def _rows(
    connection: Connection, sql: str, params: Mapping[str, object] | None = None
) -> list[tuple[Any, ...]]:
    return [tuple(row) for row in connection.execute(text(sql), params or {})]


@dataclass(frozen=True)
class PilotNetwork:
    network: SyntheticNetwork
    destination_names: Mapping[str, str | None]
    coordinates: Mapping[str, tuple[float, float]] = field(default_factory=dict)
    edge_geojson: Mapping[str, str] = field(default_factory=dict)
    priority_repair_ids: frozenset[str] = frozenset()
    cost_sources: Mapping[str, tuple[CostSource, ...]] = field(default_factory=dict)
    bundled: bool = False
    clinic_ids: frozenset[str] = frozenset()
    impact_origins: tuple[Origin, ...] | None = None


def load_pilot_network(
    engine: Engine, metric_srid: int = METRIC_SRID
) -> PilotNetwork | None:
    """None when no pilot network is loaded. Reads the database on every call (no cache), so
    each plan refresh sees the latest reports and reviews."""
    with engine.connect().execution_options(
        isolation_level="REPEATABLE READ"
    ) as connection:
        nodes = _rows(connection, _NODES, {"metric_srid": metric_srid})
        if not nodes:
            return None
        edges = _rows(connection, _EDGES)
        barrier_rows = _rows(
            connection,
            _BARRIERS,
            {
                "states": list(ACTIVE_STATES),
                "min_severity": BLOCKING_SEVERITY,
                "equity_radius": EQUITY_RADIUS_M,
            },
        )
        origins = _rows(connection, _ORIGINS)
        destinations = _rows(connection, _DESTINATIONS)
    barriers = tuple(
        Barrier(id, None, node_id, kind, severity, prob)
        for id, kind, severity, prob, node_id, _ in barrier_rows
    )
    # Steps block wheelchair users and have no repair in this model.
    steps = tuple(
        Barrier(f"steps:{id}", id, None, STEPS_TYPE, STEPS_SEVERITY, 1.0)
        for id, _, _, _, kind, _ in edges
        if kind == STEPS_TYPE
    )
    prices = tuple(price_repair(barrier) for barrier in barriers)
    instance = ProblemInstance(
        edges=tuple(Edge(id, u, v, length, {"kind": kind}) for id, u, v, length, kind, _ in edges),
        barriers=barriers + steps,
        repairs=tuple(price.repair for price in prices),
        profiles=PROFILES,
        origins=tuple(
            Origin(id, node_id, float(population), ORIGIN_GROUP)
            for id, node_id, population in origins
        ),
        destinations=tuple(
            Destination(id, node_id, category, weight)
            for id, node_id, category, weight, _, _ in destinations
        ),
        nodes=tuple(Node(id) for id, *_ in nodes),
    )  # fmt: skip
    # Metres from the area's south-west corner, so diagrams need no projection maths.
    min_x = min(x for _, x, *_ in nodes)
    min_y = min(y for _, _, y, *_ in nodes)
    positions = {id: (x - min_x, y - min_y) for id, x, y, *_ in nodes}
    return PilotNetwork(
        SyntheticNetwork(instance, positions),
        {id: name for id, _, _, _, name, _ in destinations},
        {id: (lon, lat) for id, _, _, lon, lat in nodes},
        {id: shape for id, _, _, _, _, shape in edges},
        frozenset(
            f"repair:{id}" for id, _, _, _, _, priority in barrier_rows if priority
        ),
        {price.repair.id: price.sources for price in prices},
        clinic_ids=frozenset(
            id
            for id, _, category, _, _, anchor in destinations
            if category == "healthcare" and anchor
        ),
    )
