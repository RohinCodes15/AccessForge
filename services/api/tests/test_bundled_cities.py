from time import perf_counter

import pytest
from fastapi.testclient import TestClient
from test_api import application

from accessforge_api import pilot_plans
from accessforge_api.bundled_network import load_bundled_network

SAVED_CITIES = ("dc", "seattle", "fremont")
CITIES = (
    "chicago",
    "st-louis",
    "columbus",
    "paterson",
    "pittsburgh",
    "teaneck",
)


@pytest.mark.parametrize("slug", SAVED_CITIES)
def test_city_with_saved_plans_stays_unavailable_without_its_database(
    slug: str, monkeypatch: pytest.MonkeyPatch
) -> None:
    for name in ("_refresher", "_dc_refresher", "_seattle_refresher"):
        monkeypatch.setattr(pilot_plans, name, pilot_plans._Refresher(lambda _: None))
    assert load_bundled_network(slug) is not None

    with TestClient(application()) as client:
        plan = client.get(
            "/planning/plans", params={"dataset": f"city:{slug}", "budget": 0}
        )

    assert plan.status_code == 503


@pytest.mark.parametrize("slug", CITIES)
def test_cold_city_plan_and_route_finish_within_ten_seconds(slug: str) -> None:
    pilot_plans._bundled_snapshot.cache_clear()
    network = load_bundled_network(slug)
    assert network is not None and network.destination_names
    edge = next(
        e
        for e in network.network.instance.edges
        if e.u != e.v and e.attrs["kind"] != "steps"
    )
    origin_lon, origin_lat = network.coordinates[edge.u]
    destination_lon, destination_lat = network.coordinates[edge.v]
    params = {"dataset": f"city:{slug}", "budget": 10000}
    with TestClient(application()) as client:
        start = perf_counter()
        plan = client.get("/planning/plans", params=params)
        assert plan.status_code == 200, plan.text
        data = plan.json()["data"]
        assert data["bundled_network"] and data["network"]["destinations"]
        route = client.get(
            "/routing/city-analysis",
            params={
                **params,
                "snapshot_id": data["snapshot_id"],
                "profile": "pedestrian",
                "origin_lon": origin_lon,
                "origin_lat": origin_lat,
                "destination_lon": destination_lon,
                "destination_lat": destination_lat,
            },
        )
        assert route.status_code == 200, route.text
        assert route.json()["data"]["current"]["distance_m"] > 0
        assert perf_counter() - start < 10
    pilot_plans._bundled_snapshot.cache_clear()
