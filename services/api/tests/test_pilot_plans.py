"""The Fremont pilot dataset: built from real PostGIS rows and served only once precomputed."""

from collections.abc import Iterator
from typing import cast
from unittest.mock import patch

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import Engine, text
from test_api import application

from accessforge_api import pilot_plans
from accessforge_api.pilot_network import PilotNetwork, load_pilot_network
from accessforge_api.planning import PLAN_NOT_READY_RETRY_S
from accessforge_api.planning_adapter import demo_network, network_snapshot_id
from accessforge_api.planning_schemas import PlanningDataset, PlanningMethod

N1, N2, N3 = (f"00000000-0000-4000-8000-00000000000{i}" for i in (1, 2, 3))
# A home at n1, a clinic at n3, and one raised curb at n2 on the only path between them.
TINY_PILOT = f"""
    INSERT INTO data_source VALUES
      ('osm', 'OpenStreetMap', 'ODbL 1.0', 'https://www.openstreetmap.org', 't', now()),
      ('blocks', 'Census blocks', 'Public domain', 'https://www.census.gov', 't', now());
    INSERT INTO network_node (id, geom, kind, source_id, source_ref) VALUES
      ('{N1}', ST_SetSRID(ST_MakePoint(-121.980, 37.55), 4326), 'junction', 'osm', 'n1'),
      ('{N2}', ST_SetSRID(ST_MakePoint(-121.979, 37.55), 4326), 'curb_ramp', 'osm', 'n2'),
      ('{N3}', ST_SetSRID(ST_MakePoint(-121.978, 37.55), 4326), 'junction', 'osm', 'n3');
    INSERT INTO network_edge (from_node, to_node, geom, length_m, kind, source_id, source_ref)
    VALUES
      ('{N1}', '{N2}', ST_GeomFromText('LINESTRING(-121.980 37.55, -121.979 37.55)', 4326),
       88, 'sidewalk', 'osm', 'w1'),
      ('{N2}', '{N3}', ST_GeomFromText('LINESTRING(-121.979 37.55, -121.978 37.55)', 4326),
       88, 'crossing', 'osm', 'w2');
    INSERT INTO origin (id, geom, population, node_id, source_id) VALUES
      ('060014418001000', ST_SetSRID(ST_MakePoint(-121.980, 37.55), 4326), 40, '{N1}',
       'blocks');
    INSERT INTO destination (geom, category, name, node_id, source_id, source_ref) VALUES
      (ST_SetSRID(ST_MakePoint(-121.978, 37.55), 4326), 'healthcare', 'Clinic', '{N3}',
       'osm', 'node/9');
    WITH loc AS (
      INSERT INTO location (geom) VALUES (ST_SetSRID(ST_MakePoint(-121.979, 37.55), 4326))
      RETURNING id
    )
    INSERT INTO barrier (location_id, type, description, severity, presence_prob)
    SELECT id, 'missing_curb_ramp', 'Raised curb', 3, 1.0 FROM loc;
"""


@pytest.fixture
def tiny_pilot(postgis_engine: Engine) -> Iterator[Engine]:
    with postgis_engine.begin() as connection:
        connection.execute(text(TINY_PILOT))
    yield postgis_engine


@pytest.mark.integration
def test_pilot_network_is_built_from_postgis_rows(tiny_pilot: Engine) -> None:
    pilot = load_pilot_network(tiny_pilot)

    assert pilot is not None
    instance = pilot.network.instance
    assert len(instance.nodes) == 3
    assert len(instance.edges) == 2
    (barrier,) = instance.barriers
    assert barrier.node_id == N2
    (repair,) = instance.repairs
    assert repair.cost == 4436
    assert {s.tier for s in pilot.cost_sources[repair.id]} == {"low", "typical", "high"}
    assert pilot.destination_names == {instance.destinations[0].id: "Clinic"}
    assert min(x for x, _ in pilot.network.positions.values()) == 0


@pytest.mark.integration
def test_precomputed_plan_repairs_the_curb_that_blocks_the_only_path(
    tiny_pilot: Engine,
) -> None:
    snapshot = pilot_plans.compute_snapshot(tiny_pilot)

    assert snapshot is not None
    plan = pilot_plans.pilot_plan(4436.0, snapshot)
    best = next(p for p in plan.plans if p.method == PlanningMethod.exhaustive)
    assert plan.synthetic is False
    assert best.selected_repair_ids == (plan.network.repairs[0].id,)
    assert best.delta_a > 0
    assert plan.network.destinations[0].name == "Clinic"
    assert {n.id: (n.lng, n.lat) for n in plan.network.nodes} == {
        N1: (-121.980, 37.55),
        N2: (-121.979, 37.55),
        N3: (-121.978, 37.55),
    }


def test_plans_carry_the_map_position_of_every_node() -> None:
    network = demo_network(PlanningDataset.corridor)
    lng_lat = {id: (-122.0 + i, 37.5) for i, id in enumerate(network.positions)}
    pilot = PilotNetwork(network, {}, lng_lat)

    with patch.object(pilot_plans, "load_pilot_network", return_value=pilot):
        snapshot = pilot_plans.compute_snapshot(cast(Engine, object()))

    assert snapshot is not None
    for plan in snapshot.plans.values():
        assert {n.id: (n.lng, n.lat) for n in plan.network.nodes} == lng_lat
        # Positions are display data: the snapshot still names the same network.
        assert plan.snapshot_id == network_snapshot_id(network)
    # A budget nobody precomputed is planned on request, and is drawn on the same map.
    custom = pilot_plans.pilot_plan(7.0, snapshot, dataset=PlanningDataset.city_fremont)
    assert {n.id: (n.lng, n.lat) for n in custom.network.nodes} == lng_lat


def test_negative_city_budget_is_rejected() -> None:
    with TestClient(application()) as client:
        response = client.get(
            "/planning/plans",
            params={"dataset": PlanningDataset.fremont_pilot.value, "budget": -1},
        )
    assert response.status_code == 422


def test_pilot_plan_still_computing_answers_503_with_retry_after() -> None:
    idle = pilot_plans._Refresher(lambda _: None)  # never publishes a snapshot
    with (
        patch.object(pilot_plans, "_refresher", idle),
        patch.object(pilot_plans, "_bundled_snapshot", return_value=None),
        TestClient(application()) as client,
    ):
        response = client.get(
            "/planning/plans",
            params={"dataset": PlanningDataset.fremont_pilot.value, "budget": 1},
        )
    assert response.status_code == 503
    assert response.headers["Retry-After"] == PLAN_NOT_READY_RETRY_S


@pytest.mark.parametrize(
    ("dataset", "refresher"),
    [
        (PlanningDataset.city_dc, "_dc_refresher"),
        (PlanningDataset.city_fremont, "_refresher"),
        (PlanningDataset.fremont_pilot, "_refresher"),
    ],
)
def test_planning_serves_the_requested_city_snapshot(
    dataset: PlanningDataset, refresher: str
) -> None:
    from accessforge_api.planning_adapter import build_plan, demo_network

    network = demo_network(PlanningDataset.corridor)
    canonical = (
        PlanningDataset.city_dc
        if refresher == "_dc_refresher"
        else PlanningDataset.city_fremont
    )
    plan = build_plan(network, canonical, 0, 5, {})
    snapshot = pilot_plans.PilotSnapshot(
        pilot_plans.PilotNetwork(network, {}), {0: plan}
    )
    with (
        patch.object(
            getattr(pilot_plans, refresher), "snapshot", return_value=snapshot
        ),
        TestClient(application()) as client,
    ):
        response = client.get(
            "/planning/plans", params={"dataset": dataset.value, "budget": 0}
        )

    assert response.status_code == 200
    assert response.json()["data"]["dataset"] == dataset.value
    assert response.json()["data"]["synthetic"] is False


def test_city_plan_uses_only_greedy_above_exhaustive_edge_limit() -> None:
    from accessforge_engine.synthetic import SyntheticConfig, generate_network

    from accessforge_api.planning_adapter import build_plan

    network = generate_network(
        SyntheticConfig(width=12, height=8, barrier_count=2), seed=1
    )
    plan = build_plan(network, PlanningDataset.city_seattle, 0, 5, {})

    (method,) = plan.plans
    assert method.method == PlanningMethod.greedy
    assert method.optimality_proven is False
    assert method.total_cost == 0


@pytest.mark.parametrize("presence", [0.05, 0.5, 1.0])
def test_a_city_plan_counts_unchecked_barriers_as_there(presence: float) -> None:
    """Two barriers block the only way, so just the pair helps, however sure anyone is of them."""
    from accessforge_engine.contract import (
        Barrier,
        Destination,
        Edge,
        Node,
        Origin,
        ProblemInstance,
        Profile,
        Repair,
    )
    from accessforge_engine.synthetic import SyntheticNetwork

    from accessforge_api.planning_adapter import build_plan

    instance = ProblemInstance(
        edges=(Edge("first", "a", "b", 50, {}), Edge("second", "b", "c", 50, {})),
        barriers=(
            Barrier("one", "first", None, "step", 3, presence),
            Barrier("two", "second", None, "step", 3, presence),
        ),
        repairs=(Repair("a", ("one",), 1, 1, 1), Repair("b", ("two",), 1, 1, 1)),
        profiles=(Profile("wheelchair", 1, None, frozenset({"step"}), {}, 200),),
        origins=(Origin("home", "a", 1, "all"),),
        destinations=(Destination("shop", "c", "shop", 1),),
        nodes=tuple(Node(id) for id in "abc"),
    )
    network = SyntheticNetwork(instance, {"a": (0, 0), "b": (50, 0), "c": (100, 0)})

    plan = build_plan(
        network,
        PlanningDataset.city_fremont,
        2,
        5,
        {},
        priority_repair_ids=frozenset("a"),
    )

    (method,) = plan.plans
    assert plan.accessibility_before == 0
    assert method.selected_repair_ids == ("a", "b")
    assert method.delta_a == 1


def test_equity_toggle_defaults_on_and_changes_the_repair(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    from accessforge_engine.contract import (
        Barrier,
        Destination,
        Edge,
        Node,
        Origin,
        ProblemInstance,
        Profile,
        Repair,
    )
    from accessforge_engine.synthetic import SyntheticNetwork

    from accessforge_api.planning_adapter import build_plan
    from accessforge_api.routing_adapter import recommended_plan

    instance = ProblemInstance(
        edges=(Edge("left", "a", "b", 50, {}), Edge("right", "a", "c", 50, {})),
        barriers=(
            Barrier("left", "left", None, "step", 3, 1),
            Barrier("right", "right", None, "step", 3, 1),
        ),
        repairs=(Repair("a", ("left",), 1, 1, 1), Repair("b", ("right",), 1, 1, 1)),
        profiles=(Profile("wheelchair", 1, None, frozenset({"step"}), {}, 50),),
        origins=(Origin("home", "a", 1, "all"),),
        destinations=(
            Destination("regular", "b", "grocery", 3),
            Destination("school", "c", "education", 2),
        ),
        nodes=tuple(Node(key) for key in "abc"),
    )
    network = SyntheticNetwork(instance, {"a": (0, 0), "b": (50, 0), "c": (0, 50)})
    priority = frozenset({"b"})
    pilot = pilot_plans.PilotNetwork(network, {}, priority_repair_ids=priority)
    city = PlanningDataset.city_seattle
    plain = build_plan(network, city, 1, 4, {})
    weighted = build_plan(network, city, 1, 4, {}, priority_repair_ids=priority)
    snapshot = pilot_plans.PilotSnapshot(pilot, {1: weighted}, {1: plain})
    monkeypatch.setattr(pilot_plans._seattle_refresher, "snapshot", lambda: snapshot)

    with TestClient(application()) as client:
        params = {"dataset": city.value, "budget": 1}
        default_response = client.get("/planning/plans", params=params)
        unweighted_response = client.get(
            "/planning/plans", params={**params, "equity_weighting": False}
        )

    assert default_response.status_code == unweighted_response.status_code == 200
    from accessforge_api.planning_schemas import PlanView

    default = PlanView.model_validate(default_response.json()["data"])
    unweighted = PlanView.model_validate(unweighted_response.json()["data"])
    assert default.equity_weighting is True
    assert unweighted.equity_weighting is False
    assert recommended_plan(default).selected_repair_ids == ("b",)
    assert recommended_plan(default).delta_a == 2
    assert recommended_plan(unweighted).selected_repair_ids == ("a",)
    assert recommended_plan(unweighted).delta_a == 3


@pytest.mark.integration
def test_city_prioritizes_only_repairs_within_the_anchor_radius(
    tiny_pilot: Engine,
) -> None:
    with tiny_pilot.begin() as connection:
        connection.execute(text("UPDATE destination SET equity_anchor = true"))
    nearby = load_pilot_network(tiny_pilot)

    with tiny_pilot.begin() as connection:
        connection.execute(
            text(
                "UPDATE destination SET geom = ST_SetSRID(ST_MakePoint(-121.95, 37.55), 4326)"
            )
        )
    distant = load_pilot_network(tiny_pilot)

    assert nearby is not None and distant is not None
    assert nearby.priority_repair_ids == frozenset(
        {nearby.network.instance.repairs[0].id}
    )
    assert distant.priority_repair_ids == frozenset()


def test_city_custom_dollar_budget_keeps_sourced_cost_explanation() -> None:
    from dataclasses import replace

    from accessforge_engine.contract import Barrier
    from accessforge_engine.repair_pricing import price_repair
    from accessforge_engine.synthetic import SyntheticNetwork, complementarity_case

    from accessforge_api.planning_adapter import build_plan
    from accessforge_api.routing_adapter import recommended_plan

    base = complementarity_case()
    prices = tuple(
        price_repair(Barrier(b.id, b.edge_id, None, "missing_curb_ramp", 3, 1))
        for b in base.instance.barriers
    )
    network = SyntheticNetwork(
        replace(base.instance, repairs=tuple(price.repair for price in prices)),
        base.positions,
    )
    sources = {price.repair.id: price.sources for price in prices}
    pilot = pilot_plans.PilotNetwork(network, {}, cost_sources=sources)
    city = PlanningDataset.city_fremont
    zero = build_plan(network, city, 0, 4, {})
    snapshot = pilot_plans.PilotSnapshot(pilot, {0: zero})

    plan = pilot_plans.pilot_plan(8_872, snapshot, dataset=city)

    assert plan.currency == "USD"
    assert recommended_plan(plan).total_cost == 8_872
    assert plan.network.repairs[0].cost_explanation
    assert "$4,436" in plan.network.repairs[0].cost_explanation
    assert {source.tier for source in plan.network.repairs[0].cost_sources} == {
        "low",
        "typical",
        "high",
    }
    assert (True, 8_872) in snapshot.custom_plans
