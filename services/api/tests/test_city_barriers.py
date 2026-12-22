"""Unit tests for GET /cities/{slug}/barriers merged barrier endpoint."""

import json
from pathlib import Path

import pytest
from conftest import UNIT_DATABASE_URL
from fastapi import FastAPI
from fastapi.testclient import TestClient

from accessforge_api import barriers
from accessforge_api.config import Settings
from accessforge_api.main import create_app


def make_app(barriers_dir: Path | None = None) -> FastAPI:
    app = create_app(Settings(database_url=UNIT_DATABASE_URL, _env_file=None))
    if barriers_dir is not None:
        app.state.barriers_dir = barriers_dir
    return app


def test_fremont_returns_real_osm_inferred_barriers_with_odbl_license() -> None:
    with TestClient(make_app()) as client:
        response = client.get("/cities/fremont/barriers")

    assert response.status_code == 200
    assert response.headers["Cache-Control"] == "public, max-age=3600"
    body = response.json()
    assert body["error"] is None
    data = body["data"]
    assert data["city"] == "fremont"
    assert data["city_name"] == "Fremont, CA"
    assert data["total"] > 0
    assert body["meta"]["total"] == data["total"]
    assert body["meta"]["returned"] == len(data["barriers"])
    assert data["sources"] == [
        {
            "source": "osm_inferred",
            "name": "OpenStreetMap (tag-inferred fallback)",
            "license": "ODbL 1.0",
            "license_url": "https://opendatacommons.org/licenses/odbl/1-0/",
            "attribution": "© OpenStreetMap contributors",
            "inferred": True,
        }
    ]
    sample = data["barriers"][0]
    assert sample["source"] == "osm_inferred"
    assert sample["license"] == "ODbL 1.0"
    assert sample["attribution"] == "© OpenStreetMap contributors"
    assert sample["inferred"] is True


def test_seattle_merges_project_sidewalk_and_sdot_sources(tmp_path: Path) -> None:
    ps_payload = {
        "type": "FeatureCollection",
        "source": "project_sidewalk",
        "features": [
            {
                "type": "Feature",
                "id": "ps-101",
                "geometry": {"type": "Point", "coordinates": [-122.3321, 47.6062]},
                "properties": {
                    "label_type": "NoCurbRamp",
                    "severity": 4,
                },
            },
            # Duplicate of ps-101 should be deduplicated
            {
                "type": "Feature",
                "id": "ps-101",
                "geometry": {"type": "Point", "coordinates": [-122.3321, 47.6062]},
                "properties": {"label_type": "NoCurbRamp", "severity": 4},
            },
        ],
    }
    sdot_payload = {
        "source": "seattle_sdot",
        "barriers": [
            {
                "id": "sdot-42",
                "barrier_type": "missing_curb_ramp",
                "lat": 47.6101,
                "lon": -122.3420,
                "reasons": ["condition=poor"],
            }
        ],
    }
    (tmp_path / "seattle_project_sidewalk.geojson").write_text(
        json.dumps(ps_payload), encoding="utf-8"
    )
    (tmp_path / "seattle_sdot.json").write_text(
        json.dumps(sdot_payload), encoding="utf-8"
    )

    with TestClient(make_app(tmp_path)) as client:
        response = client.get("/cities/seattle/barriers")

    assert response.status_code == 200
    data = response.json()["data"]
    assert data["city"] == "seattle"
    assert data["total"] == 2
    by_source = {item["source"]: item for item in data["barriers"]}
    assert set(by_source) == {"project_sidewalk", "seattle_sdot"}
    assert by_source["project_sidewalk"]["license"] == "CC0 1.0"
    assert by_source["project_sidewalk"]["severity"] == 4
    assert by_source["project_sidewalk"]["inferred"] is False
    assert "PDDL 1.0" in by_source["seattle_sdot"]["license"]
    assert by_source["seattle_sdot"]["reasons"] == ["condition=poor"]
    assert {src["source"] for src in data["sources"]} == {
        "project_sidewalk",
        "seattle_sdot",
    }


def test_dc_returns_default_sources_when_data_files_not_present(
    tmp_path: Path,
) -> None:
    with TestClient(make_app(tmp_path)) as client:
        response = client.get("/cities/dc/barriers")

    assert response.status_code == 200
    data = response.json()["data"]
    assert data["city"] == "dc"
    assert data["city_name"] == "Washington, DC"
    assert data["total"] == 0
    assert data["barriers"] == []
    assert {src["source"] for src in data["sources"]} == {
        "dc_ddot",
        "project_sidewalk",
    }


def test_filtering_and_pagination_work_on_city_barriers(tmp_path: Path) -> None:
    payload = [
        {
            "id": "ps-1",
            "source": "project_sidewalk",
            "barrier_type": "surface_problem",
            "lat": 38.9072,
            "lon": -77.0369,
        },
        {
            "id": "ps-2",
            "source": "project_sidewalk",
            "barrier_type": "missing_curb_ramp",
            "lat": 38.9080,
            "lon": -77.0370,
        },
        {
            "id": "ddot-1",
            "source": "dc_ddot",
            "barrier_type": "missing_curb_ramp",
            "lat": 38.9090,
            "lon": -77.0380,
        },
    ]
    (tmp_path / "dc.json").write_text(json.dumps(payload), encoding="utf-8")

    with TestClient(make_app(tmp_path)) as client:
        filtered = client.get(
            "/cities/dc/barriers",
            params={"source": "project_sidewalk", "barrier_type": "missing_curb_ramp"},
        )
        paged = client.get("/cities/dc/barriers", params={"limit": 1, "offset": 1})

    assert filtered.status_code == 200
    assert filtered.json()["data"]["total"] == 1
    assert filtered.json()["data"]["barriers"][0]["id"] == "ps-2"

    assert paged.status_code == 200
    assert paged.json()["meta"] == {"total": 3, "returned": 1, "offset": 1, "limit": 1}
    assert len(paged.json()["data"]["barriers"]) == 1


@pytest.mark.parametrize("slug", ["boston", "unknown-city", "123"])
def test_unknown_city_slug_returns_404(slug: str) -> None:
    with TestClient(make_app()) as client:
        response = client.get(f"/cities/{slug}/barriers")

    assert response.status_code == 404
    assert response.json()["error"]["code"] == "http_error"


def test_installed_api_reads_barriers_from_the_deployment_root(
    monkeypatch: pytest.MonkeyPatch,
    tmp_path: Path,
) -> None:
    assets = tmp_path / barriers.BARRIERS_RELATIVE_PATH
    assets.parent.mkdir()
    assets.symlink_to(barriers.DEFAULT_BARRIERS_DIR, target_is_directory=True)
    monkeypatch.setattr(barriers, "DEFAULT_BARRIERS_DIR", tmp_path / "missing")
    monkeypatch.chdir(tmp_path)
    with TestClient(make_app()) as client:
        response = client.get("/cities/fremont/barriers", params={"limit": 1})

    assert response.status_code == 200
    assert response.json()["data"]["total"] > 0
