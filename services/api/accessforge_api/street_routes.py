"""Route between geographic points on the same city snapshot as the repair plan."""

import json
from collections.abc import Mapping
from math import asin, cos, radians, sin, sqrt

from accessforge_engine.optimization import ENGINE_VERSION

from .pilot_network import PilotNetwork
from .pilot_plans import pilot_plan, pilot_snapshot
from .planning_schemas import PlanningDataset
from .routing_adapter import StaleSnapshotError, recommended_plan
from .routing_core import NodeRouteQuery, compare_node_routes
from .routing_schemas import (
    RouteBarrierView,
    RouteOutcome,
    SnappedPoint,
    StreetGeometry,
    StreetRouteAnalysisView,
    StreetRouteOutcome,
)

Point = tuple[float, float]  # WGS84 longitude, latitude
EARTH_RADIUS_M = 6_371_008.8
MAX_SNAP_DISTANCE_M = 200.0


def _distance_m(a: Point, b: Point) -> float:
    lon_a, lat_a = map(radians, a)
    lon_b, lat_b = map(radians, b)
    haversine = sin((lat_b - lat_a) / 2) ** 2 + (
        cos(lat_a) * cos(lat_b) * sin((lon_b - lon_a) / 2) ** 2
    )
    return 2 * EARTH_RADIUS_M * asin(sqrt(min(1.0, haversine)))


def _snap(point: Point, coordinates: Mapping[str, Point]) -> SnappedPoint:
    distance, node_id = min(
        ((_distance_m(point, xy), node_id) for node_id, xy in coordinates.items()),
        default=(float("inf"), ""),
    )
    if distance > MAX_SNAP_DISTANCE_M:
        raise LookupError(f"No routable vertex within {MAX_SNAP_DISTANCE_M:g} m.")
    return SnappedPoint(
        node_id=node_id, coordinates=coordinates[node_id], snap_distance_m=distance
    )


def _street_outcome(
    outcome: RouteOutcome,
    network: PilotNetwork,
    edge_starts: Mapping[str, str],
    affecting: tuple[RouteBarrierView, ...],
) -> StreetRouteOutcome:
    segments = []
    for edge_id, start in zip(outcome.edge_ids, outcome.node_ids):
        coordinates = json.loads(network.edge_geojson[edge_id])["coordinates"]
        segments.append(
            coordinates if edge_starts[edge_id] == start else coordinates[::-1]
        )
    encountered = {barrier.id for barrier in outcome.barriers_on_route}
    return StreetRouteOutcome(
        **outcome.model_dump(),
        geometry=StreetGeometry(coordinates=tuple(segments)) if segments else None,
        barriers_avoided=tuple(
            b for b in affecting if b.blocks_profile and b.id not in encountered
        )
        if outcome.distance_m is not None
        else (),
    )


def analyze_street_route(
    dataset: PlanningDataset,
    origin: Point,
    destination: Point,
    profile_id: str,
    budget: float,
    expected_snapshot_id: str | None,
    *,
    equity_weighting: bool = True,
) -> StreetRouteAnalysisView:
    if not dataset.is_city:
        raise ValueError("Coordinate routing requires a city dataset.")
    snapshot = pilot_snapshot(dataset)
    planned = pilot_plan(
        budget, snapshot, dataset=dataset, equity_weighting=equity_weighting
    )
    if expected_snapshot_id not in (None, planned.snapshot_id):
        raise StaleSnapshotError(planned.snapshot_id)
    network = snapshot.network
    start = _snap(origin, network.coordinates)
    end = _snap(destination, network.coordinates)
    plan = recommended_plan(planned)
    instance = network.network.instance
    comparison = compare_node_routes(
        instance,
        NodeRouteQuery(start.node_id, end.node_id, profile_id),
        plan.selected_repair_ids,
    )
    edge_starts = {edge.id: edge.u for edge in instance.edges}
    return StreetRouteAnalysisView(
        dataset=dataset.value,
        budget=budget,
        engine_version=ENGINE_VERSION,
        snapshot_id=planned.snapshot_id,
        profile_id=profile_id,
        origin=start,
        destination=end,
        recommended_repair_ids=plan.selected_repair_ids,
        recommended_cost=plan.total_cost,
        threshold_m=comparison.threshold_m,
        affecting_barriers=comparison.affecting_barriers,
        limitations=comparison.limitations
        + (
            ("Uses a small bundled OpenStreetMap extract with modeled sample origins.",)
            if network.bundled
            else ()
        ),
        current=_street_outcome(
            comparison.current, network, edge_starts, comparison.affecting_barriers
        ),
        after_repairs=_street_outcome(
            comparison.after_repairs,
            network,
            edge_starts,
            comparison.affecting_barriers,
        ),
    )
