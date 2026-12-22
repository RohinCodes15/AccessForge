"""Real PostGIS report transport and transaction tests; no repository/DB mocks."""

from collections.abc import Iterator
from datetime import UTC, datetime
from uuid import uuid4

import pytest
from alembic import command
from alembic.config import Config
from fastapi.testclient import TestClient
from sqlalchemy import Engine, func, select, text, update
from sqlalchemy.orm import Session
from test_api import application
from test_reports_unit import PAYLOAD

from accessforge_api.database import get_session
from accessforge_api.models import (
    Barrier,
    EvidenceProvenance,
    Location,
    Report,
    ReportPhoto,
)
from accessforge_api.schemas import VerificationStatus

pytestmark = pytest.mark.integration


@pytest.fixture
def report_client(postgis_engine: Engine) -> Iterator[TestClient]:
    app = application()

    def real_session() -> Iterator[Session]:
        with Session(postgis_engine) as session:
            yield session

    app.dependency_overrides[get_session] = real_session
    with TestClient(app) as client:
        yield client


def test_submission_persists_unverified_barrier_location_report_and_evidence(
    report_client: TestClient, postgis_engine: Engine
) -> None:
    response = report_client.post("/reports", json=PAYLOAD)
    assert response.status_code == 201
    report = response.json()["data"]
    assert report["state"] == "unverified"
    assert report["description"] == "Example barrier"
    assert report["location"] == PAYLOAD["location"]
    assert report["evidence"][0]["source"] == "community_report"
    assert report["evidence"][0]["source_ref"] == report["id"]
    # The public read hides unmoderated text; everything else matches the submission.
    public = report_client.get(response.headers["Location"]).json()["data"]
    assert public == {**report, "description": None}
    with Session(postgis_engine) as session:
        assert all(
            session.scalar(select(func.count()).select_from(model)) == 1
            for model in (Report, Barrier, Location, EvidenceProvenance)
        )
        assert session.scalar(select(Barrier.presence_prob)) == 0.5


def test_filter_pagination_and_original_description(
    report_client: TestClient, postgis_engine: Engine
) -> None:
    created = [
        report_client.post(
            "/reports",
            json={
                **PAYLOAD,
                "type": "surface_problem" if i % 2 else "obstruction",
                "description": f"Synthetic report {i}",
            },
        ).json()["data"]
        for i in range(5)
    ]
    with Session(postgis_engine) as session, session.begin():
        session.execute(
            update(Barrier)
            .where(Barrier.id == created[0]["barrier_id"])
            .values(
                state=VerificationStatus.confirmed,
                description="Updated barrier assessment",
            )
        )
        session.execute(
            update(Report).values(created_at=datetime(2026, 1, 1, tzinfo=UTC))
        )
    filtered = report_client.get("/reports?type=obstruction&state=confirmed").json()
    assert filtered["meta"]["total"] == 1
    assert filtered["data"][0]["id"] == created[0]["id"]
    assert filtered["data"][0]["description"] == "Synthetic report 0"
    page1 = report_client.get("/reports?page=1&limit=2").json()
    page2 = report_client.get("/reports?page=2&limit=2").json()
    expected = sorted((r["id"] for r in created), reverse=True)
    assert [r["id"] for r in page1["data"]] == expected[:2]
    assert [r["id"] for r in page2["data"]] == expected[2:4]
    assert page1["meta"] == {"page": 1, "limit": 2, "total": 5}
    empty = report_client.get("/reports?page=4&limit=2").json()
    assert empty["data"] == [] and empty["meta"]["total"] == 5


def test_missing_report_and_empty_filtered_list(report_client: TestClient) -> None:
    assert report_client.get(f"/reports/{uuid4()}").status_code == 404
    assert report_client.get("/reports?state=resolved").json()["data"] == []


def test_failed_provenance_insert_rolls_back_the_entire_submission(
    report_client: TestClient, postgis_engine: Engine
) -> None:
    with postgis_engine.begin() as connection:
        connection.execute(
            text(
                "ALTER TABLE evidence_provenance ADD CONSTRAINT test_reject_evidence CHECK (false)"
            )
        )
    response = report_client.post("/reports", json=PAYLOAD)
    assert response.status_code == 503
    assert "INSERT" not in response.text
    with Session(postgis_engine) as session:
        assert all(
            session.scalar(select(func.count()).select_from(model)) == 0
            for model in (Report, Barrier, Location, EvidenceProvenance)
        )


def test_reports_migration_preserves_foundation_data_on_downgrade(
    report_client: TestClient, postgis_engine: Engine, migration_config: Config
) -> None:
    assert report_client.post("/reports", json=PAYLOAD).status_code == 201
    with postgis_engine.begin() as connection:
        migration_config.attributes["connection"] = connection
        command.downgrade(migration_config, "0001_foundation")
        for table in ("location", "barrier", "evidence_provenance"):
            assert connection.scalar(text(f"SELECT count(*) FROM {table}")) == 1
        command.upgrade(migration_config, "head")
        assert connection.scalar(text("SELECT count(*) FROM report")) == 0


def test_summary_counts_reports_by_state_and_type_without_details(
    report_client: TestClient, postgis_engine: Engine
) -> None:
    empty = report_client.get("/reports/summary").json()["data"]
    assert empty == {
        "total": 0,
        "by_state": {},
        "by_type": {},
        "first_report_at": None,
        "last_report_at": None,
    }
    created = [
        report_client.post("/reports", json={**PAYLOAD, "type": kind}).json()["data"]
        for kind in ("obstruction", "obstruction", "steep_slope")
    ]
    with Session(postgis_engine) as session, session.begin():
        session.execute(
            update(Barrier)
            .where(Barrier.id == created[0]["barrier_id"])
            .values(state=VerificationStatus.confirmed)
        )
    summary = report_client.get("/reports/summary").json()["data"]
    assert summary["total"] == 3
    assert summary["by_state"] == {"confirmed": 1, "unverified": 2}
    assert summary["by_type"] == {"obstruction": 2, "steep_slope": 1}
    assert summary["first_report_at"] == created[0]["created_at"]
    assert summary["last_report_at"] == created[2]["created_at"]
    assert set(summary) == {
        "total",
        "by_state",
        "by_type",
        "first_report_at",
        "last_report_at",
    }


def test_photo_report_persists_stripped_resized_jpeg_and_suggestions_for_reviewers_only(
    report_client: TestClient, postgis_engine: Engine
) -> None:
    from hashlib import sha256
    from io import BytesIO

    from conftest import UNIT_DATABASE_URL
    from PIL import Image
    from test_photo_reports import EXIF_GPS_IFD_TAG, make_jpeg_with_gps_exif

    from accessforge_api.config import Settings
    from accessforge_api.main import create_app

    reviewer_key = "postgis-reviewer-key"
    reviewer_id = uuid4()
    app = create_app(
        Settings(
            database_url=UNIT_DATABASE_URL,
            reviewer_keys=f"{reviewer_id}:{sha256(reviewer_key.encode()).hexdigest()}",
            _env_file=None,
        )
    )

    def real_session() -> Iterator[Session]:
        with Session(postgis_engine) as session:
            yield session

    app.dependency_overrides[get_session] = real_session
    raw_jpeg = make_jpeg_with_gps_exif(width=2000, height=1500)

    with TestClient(app) as client:
        uploaded = client.post(
            "/reports/photo",
            data={
                "description": "Broken curb ramp with photo",
                "longitude": "-121.9886",
                "latitude": "37.5485",
                "suggested_type": "missing_curb_ramp",
                "suggested_severity": "4",
                "suggested_confidence": "0.88",
            },
            files={"photo": ("ramp.jpg", raw_jpeg, "image/jpeg")},
        )
        assert uploaded.status_code == 201
        report_id = uploaded.json()["data"]["id"]

        assert client.get(f"/reports/{report_id}/photo").status_code == 401
        assert client.get(f"/reports/{report_id}").json()["data"]["photo"] is None

        auth = {"Authorization": f"Bearer {reviewer_key}"}
        photo_resp = client.get(f"/reports/{report_id}/photo", headers=auth)
        assert photo_resp.status_code == 200
        assert photo_resp.headers["content-type"] == "image/jpeg"
        with Image.open(BytesIO(photo_resp.content)) as img:
            assert img.size == (1280, 960)
            assert img.getexif().get_ifd(EXIF_GPS_IFD_TAG) == {}

    with Session(postgis_engine) as session:
        assert session.scalar(select(func.count()).select_from(ReportPhoto)) == 1
