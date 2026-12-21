import json
from dataclasses import replace

import pytest
from accessforge_engine.contract import Edge
from accessforge_engine.synthetic import SyntheticNetwork, complementarity_case
from fastapi.testclient import TestClient
from sqlalchemy import Engine, text
from test_api import application
from test_pilot_plans import TINY_PILOT

from accessforge_api import street_routes
from accessforge_api.pilot_network import PilotNetwork
from accessforge_api.pilot_plans import PilotSnapshot, compute_snapshot
from accessforge_api.planning_adapter import build_plan
from accessforge_api.planning_schemas import PlanningDataset

QUERY = {
    "origin_lon": -121.978,
    "origin_lat": 37.55,
    "destination_lon": -121.980,
    "destination_lat": 37.55,
    "profile": "wheelchair",
    "budget": 2,
}


@pytest.fixture
def city_snapshot() -> PilotSnapshot:
    base = complementarity_case()
    instance = replace(
        base.instance,
        edges=(*base.instance.edges, Edge("detour", "a", "c", 1000, {"incline": 0})),
        repairs=tuple(
            replace(r, cost=1, cost_low=1, cost_high=1) for r in base.instance.repairs
        ),
    )
    network = SyntheticNetwork(instance, base.positions)
    coordinates = {
        "a": (-121.980, 37.55),
        "b": (-121.979, 37.55),
        "c": (-121.978, 37.55),
    }
    shapes = {
        "e0": [coordinates["a"], (-121.9795, 37.5501), coordinates["b"]],
        "e1": [coordinates["b"], coordinates["c"]],
        "detour": [coordinates["a"], (-121.979, 37.554), coordinates["c"]],
    }
    pilot = PilotNetwork(
        network,
        {},
        coordinates,
        {
            key: json.dumps({"type": "LineString", "coordinates": shape})
            for key, shape in shapes.items()
        },
    )
    plan = build_plan(network, PlanningDataset.city_fremont, 2, 5, {})
    return PilotSnapshot(pilot, {2: plan})


@pytest.mark.parametrize(
    "dataset", ["city:dc", "city:seattle", "city:fremont", "fremont_pilot"]
)
def test_city_routes_show_detour_and_repaired_street(
    city_snapshot: PilotSnapshot, dataset: str, monkeypatch: pytest.MonkeyPatch
) -> None:
    def snapshot(selected: PlanningDataset) -> PilotSnapshot:
        assert selected.value == dataset
        return city_snapshot

    monkeypatch.setattr(street_routes, "pilot_snapshot", snapshot)
    with TestClient(application()) as client:
        response = client.get(
            "/routing/city-analysis", params={**QUERY, "dataset": dataset}
        )

    assert response.status_code == 200
    data = response.json()["data"]
    assert data["dataset"] == dataset
    assert data["synthetic"] is False
    assert data["origin"]["node_id"] == "c"
    assert data["destination"]["snap_distance_m"] == 0
    assert data["current"]["status"] == "accessible"
    assert data["current"]["edge_ids"] == ["detour"]
    assert data["current"]["distance_m"] == 1000
    assert data["after_repairs"]["distance_m"] == 50
    assert data["after_repairs"]["edge_ids"] == ["e1", "e0"]
    for outcome in ("current", "after_repairs"):
        assert {b["id"] for b in data[outcome]["barriers_avoided"]} == {"b0", "b1"}
    assert data["after_repairs"]["geometry"] == {
        "type": "MultiLineString",
        "coordinates": [
            [[-121.978, 37.55], [-121.979, 37.55]],
            [[-121.979, 37.55], [-121.9795, 37.5501], [-121.980, 37.55]],
        ],
    }


@pytest.mark.parametrize(
    ("override", "status"),
    [
        ({"origin_lat": 91}, 422),
        ({"origin_lon": 0}, 404),
        ({"dataset": "corridor"}, 422),
        ({"snapshot_id": "stale"}, 409),
    ],
)
def test_city_route_rejects_invalid_requests(
    city_snapshot: PilotSnapshot,
    override: dict[str, object],
    status: int,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(street_routes, "pilot_snapshot", lambda _: city_snapshot)
    with TestClient(application()) as client:
        response = client.get(
            "/routing/city-analysis",
            params={**QUERY, "dataset": "city:fremont", **override},
        )
    assert response.status_code == status


@pytest.mark.integration
def test_city_routes_read_geometry_and_barriers_from_postgis(
    postgis_engine: Engine,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    with postgis_engine.begin() as connection:
        connection.execute(text(TINY_PILOT))
    snapshot = compute_snapshot(postgis_engine)
    assert snapshot is not None
    monkeypatch.setattr(street_routes, "pilot_snapshot", lambda _: snapshot)
    with TestClient(application()) as client:
        response = client.get(
            "/routing/city-analysis",
            params={**QUERY, "dataset": "city:fremont", "budget": 4436},
        )
    assert response.status_code == 200
    data = response.json()["data"]
    assert data["current"]["status"] == "no_route"
    assert data["after_repairs"]["distance_m"] == 176
    assert len(data["after_repairs"]["geometry"]["coordinates"]) == 2
    assert len(data["after_repairs"]["barriers_avoided"]) == 1
