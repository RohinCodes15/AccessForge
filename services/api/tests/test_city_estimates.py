from math import cos, radians
from unittest.mock import Mock

import pytest
from fastapi.testclient import TestClient
from test_api import application

from accessforge_api import barriers, city_estimates


@pytest.fixture
def clean_cache(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(barriers, "_city_estimates", city_estimates.CityEstimateCache())


def test_estimate_returns_filtered_osm_barriers_and_reuses_cached_city(
    monkeypatch: pytest.MonkeyPatch, clean_cache: None
) -> None:
    lookup = Mock(return_value=("Example, Oregon, United States", 45, -122))
    fetch = Mock(
        return_value=[
            {
                "type": "node",
                "id": 1,
                "lat": 45,
                "lon": -122,
                "tags": {"kerb": "raised"},
            },
            {
                "type": "way",
                "id": 2,
                "center": {"lat": 45, "lon": -122},
                "tags": {"highway": "steps"},
            },
            {
                "type": "node",
                "id": 3,
                "lat": 46,
                "lon": -122,
                "tags": {"kerb": "raised"},
            },
        ]
    )
    monkeypatch.setattr(city_estimates, "lookup_city", lookup)
    monkeypatch.setattr(city_estimates, "fetch_osm_elements", fetch)
    client = TestClient(application())

    result = client.get("/cities/estimate", params={"city": " Example,  OR "})
    page = client.get(
        "/cities/estimate", params={"city": "example,or", "limit": 1, "offset": 1}
    )
    filtered = client.get(
        "/cities/estimate",
        params={
            "city": "example, OR",
            "barrier_type": "missing_curb_ramp",
        },
    )

    assert result.status_code == 200
    data = result.json()["data"]
    assert data["estimate"] is True
    assert data["total"] == 2
    assert [record["id"] for record in data["barriers"]] == ["node/1", "way/2"]
    assert data["sources"][0]["source"] == "osm_inferred"
    assert data["barriers"][0]["inferred"] is True
    assert page.json()["data"]["barriers"][0]["id"] == "way/2"
    assert filtered.json()["data"]["total"] == 1
    assert result.headers["Cache-Control"] == "public, max-age=3600"
    lookup.assert_called_once_with("example, or")
    fetch.assert_called_once()
    (box,) = fetch.call_args.args
    lat_m = radians(box.north - box.south) * city_estimates.EARTH_RADIUS_M
    lon_m = (
        radians(box.east - box.west) * city_estimates.EARTH_RADIUS_M * cos(radians(45))
    )
    assert (lat_m, lon_m) == pytest.approx((2000, 2000))


def test_unknown_city_returns_404_without_querying_overpass(
    monkeypatch: pytest.MonkeyPatch, clean_cache: None
) -> None:
    monkeypatch.setattr(city_estimates, "lookup_city", Mock(return_value=None))
    fetch = Mock()
    monkeypatch.setattr(city_estimates, "fetch_osm_elements", fetch)

    response = TestClient(application()).get(
        "/cities/estimate", params={"city": "Unknown"}
    )

    assert response.status_code == 404
    fetch.assert_not_called()


def test_upstream_failure_is_retryable_and_is_not_cached(
    monkeypatch: pytest.MonkeyPatch, clean_cache: None
) -> None:
    monkeypatch.setattr(
        city_estimates, "lookup_city", Mock(return_value=("Example", 45, -122))
    )
    fetch = Mock(side_effect=[RuntimeError("upstream unavailable"), []])
    monkeypatch.setattr(city_estimates, "fetch_osm_elements", fetch)
    monkeypatch.setattr(city_estimates, "GEOCODER_INTERVAL_S", 0)
    client = TestClient(application())

    assert client.get("/cities/estimate", params={"city": "Example"}).status_code == 503
    assert (
        client.get("/cities/estimate", params={"city": "Example"}).json()["data"][
            "total"
        ]
        == 0
    )
    assert fetch.call_count == 2


def test_us_geocoding_matches_settlement_alias_and_requests_us_only(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    from io import BytesIO
    from urllib.parse import parse_qs, urlsplit

    def open_geocoder(request: object, *, timeout: int) -> BytesIO:
        from urllib.request import Request

        assert isinstance(request, Request)
        params = parse_qs(urlsplit(request.full_url).query)
        assert params["countrycodes"] == ["us"]
        assert params["q"] == ["new york city, ny"]
        assert timeout == city_estimates.GEOCODER_TIMEOUT_S
        return BytesIO(b"""[
            {"name":"New York City","addresstype":"attraction"},
            {"name":"New York","addresstype":"city","namedetails":{"alt_name":"New York City"},
             "display_name":"New York, United States","lat":"40.71","lon":"-74.00"}
        ]""")

    monkeypatch.setattr(city_estimates, "urlopen", open_geocoder)
    assert city_estimates.lookup_city("new york city, ny") == (
        "New York, United States",
        40.71,
        -74.0,
    )
