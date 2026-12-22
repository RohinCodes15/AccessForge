"""Tests for photo report EXIF/GPS stripping, resizing, suggestions, and reviewer gating."""

from datetime import UTC, datetime
from hashlib import sha256
from io import BytesIO
from unittest.mock import patch
from uuid import UUID, uuid4

import pytest
from conftest import UNIT_DATABASE_URL
from fastapi import FastAPI
from fastapi.testclient import TestClient
from PIL import Image
from test_api import application

from accessforge_api.config import Settings
from accessforge_api.main import create_app
from accessforge_api.photo_processing import (
    MAX_PHOTO_DIMENSION,
    MAX_UPLOAD_BYTES,
    InvalidPhotoError,
    PhotoTooLargeError,
    ProcessedPhoto,
    sanitize_and_resize_photo,
)
from accessforge_api.report_schemas import (
    EvidenceView,
    PhotoReportCreate,
    ReportPhotoView,
    ReportView,
    redact_for_public,
)
from accessforge_api.schemas import (
    BarrierType,
    EvidenceSource,
    LocationInput,
    VerificationStatus,
)

REVIEWER_ID = uuid4()
REVIEWER_KEY = "photo-reviewer-fixture-key"
KEY_DIGEST = sha256(REVIEWER_KEY.encode()).hexdigest()

EXIF_MAKE_TAG = 0x010F
EXIF_MODEL_TAG = 0x0110
EXIF_ORIENTATION_TAG = 0x0112
EXIF_GPS_IFD_TAG = 0x8825
EXIF_DATETIME_ORIGINAL_TAG = 0x9003


def reviewer_app() -> FastAPI:
    return create_app(
        Settings(
            database_url=UNIT_DATABASE_URL,
            reviewer_keys=f"{REVIEWER_ID}:{KEY_DIGEST}",
            _env_file=None,
        )
    )


def make_jpeg_with_gps_exif(
    width: int = 2400,
    height: int = 1800,
    orientation: int | None = None,
) -> bytes:
    """Build a real JPEG carrying GPS coordinates and camera EXIF metadata."""
    image = Image.new("RGB", (width, height), color=(40, 120, 200))
    exif = Image.Exif()
    exif[EXIF_MAKE_TAG] = "PrivateCameraMaker"
    exif[EXIF_MODEL_TAG] = "PrivateCameraModel"
    exif[EXIF_DATETIME_ORIGINAL_TAG] = "2026:12:21 15:00:00"
    if orientation is not None:
        exif[EXIF_ORIENTATION_TAG] = orientation
    exif[EXIF_GPS_IFD_TAG] = {
        1: "N",
        2: (37.0, 32.0, 54.0),
        3: "W",
        4: (121.0, 59.0, 18.0),
        6: 15.0,
    }
    buffer = BytesIO()
    image.save(buffer, format="JPEG", quality=90, exif=exif.tobytes())
    return buffer.getvalue()


def make_rgba_png(width: int = 600, height: int = 400) -> bytes:
    image = Image.new("RGBA", (width, height), color=(255, 0, 0, 128))
    buffer = BytesIO()
    image.save(buffer, format="PNG")
    return buffer.getvalue()


def example_photo_report(
    processed: ProcessedPhoto,
    payload: PhotoReportCreate,
    report_id: UUID | None = None,
    state: VerificationStatus = VerificationStatus.unverified,
) -> ReportView:
    now = datetime.now(UTC)
    rid = report_id or uuid4()
    return ReportView(
        id=rid,
        barrier_id=uuid4(),
        type=payload.type,
        description=payload.description,
        location=payload.location,
        severity=payload.severity,
        state=state,
        created_at=now,
        evidence=(
            EvidenceView(
                source=EvidenceSource.community_report,
                source_ref=str(rid),
                source_version=None,
                observed_at=now,
                recorded_at=now,
            ),
        ),
        photo=ReportPhotoView(
            media_type=processed.media_type,
            width=processed.width,
            height=processed.height,
            suggested_type=payload.suggested_type,
            suggested_severity=payload.suggested_severity,
            suggested_confidence=payload.suggested_confidence,
        ),
    )


def test_sanitize_and_resize_strips_gps_exif_and_resizes_oversized_photo() -> None:
    raw = make_jpeg_with_gps_exif(width=2400, height=1800)
    with Image.open(BytesIO(raw)) as original:
        assert original.getexif().get_ifd(EXIF_GPS_IFD_TAG) != {}
    assert b"PrivateCameraMaker" in raw

    processed = sanitize_and_resize_photo(raw)

    assert processed.media_type == "image/jpeg"
    assert processed.width == MAX_PHOTO_DIMENSION
    assert processed.height == 960
    assert b"Exif" not in processed.image_bytes
    assert b"PrivateCameraMaker" not in processed.image_bytes
    assert b"PrivateCameraModel" not in processed.image_bytes
    with Image.open(BytesIO(processed.image_bytes)) as sanitized:
        assert sanitized.format == "JPEG"
        assert sanitized.size == (1280, 960)
        assert len(sanitized.getexif()) == 0
        assert sanitized.getexif().get_ifd(EXIF_GPS_IFD_TAG) == {}


def test_sanitize_transposes_exif_orientation_before_stripping_and_handles_rgba_png() -> (
    None
):
    # Orientation 6 rotates a 1800x2400 buffer 90deg CW into 2400x1800 -> 1280x960.
    rotated_raw = make_jpeg_with_gps_exif(width=1800, height=2400, orientation=6)
    rotated = sanitize_and_resize_photo(rotated_raw)
    assert (rotated.width, rotated.height) == (1280, 960)

    png_processed = sanitize_and_resize_photo(make_rgba_png(width=600, height=400))
    assert (png_processed.width, png_processed.height) == (600, 400)
    assert png_processed.media_type == "image/jpeg"


def test_sanitize_rejects_empty_oversized_corrupt_and_unsupported_formats() -> None:
    with pytest.raises(InvalidPhotoError):
        sanitize_and_resize_photo(b"")
    with pytest.raises(InvalidPhotoError):
        sanitize_and_resize_photo(b"not-an-image")
    with pytest.raises(PhotoTooLargeError):
        sanitize_and_resize_photo(b"x" * (MAX_UPLOAD_BYTES + 1))

    gif_buf = BytesIO()
    Image.new("RGB", (32, 32)).save(gif_buf, format="GIF")
    with pytest.raises(InvalidPhotoError):
        sanitize_and_resize_photo(gif_buf.getvalue())


def test_upload_endpoint_strips_location_resizes_and_stores_browser_suggestions() -> (
    None
):
    raw_gps_jpeg = make_jpeg_with_gps_exif(width=2000, height=1500)
    captured: dict[str, object] = {}

    def fake_create(
        _session: object, payload: PhotoReportCreate, photo: ProcessedPhoto
    ) -> ReportView:
        captured["payload"] = payload
        captured["photo"] = photo
        return example_photo_report(photo, payload)

    with (
        patch(
            "accessforge_api.reports.report_repository.create_photo_report",
            side_effect=fake_create,
        ),
        TestClient(reviewer_app()) as client,
    ):
        response = client.post(
            "/reports/photo",
            data={
                "description": "  Heaved sidewalk slab near bus stop  ",
                "longitude": "-122.3321",
                "latitude": "47.6128",
                "type": "missing_curb_ramp",
                "severity": "5",
                "suggested_type": "surface_problem",
                "suggested_severity": "4",
                "suggested_confidence": "0.87",
            },
            files={"photo": ("capture.jpg", raw_gps_jpeg, "image/jpeg")},
        )

    assert response.status_code == 201
    assert response.headers["Cache-Control"] == "private, no-store"
    body = response.json()["data"]
    assert response.headers["Location"] == f"/reports/{body['id']}"
    assert body["state"] == "unverified"
    assert body["type"] == "missing_curb_ramp"
    assert body["severity"] == 5
    assert body["description"] == "Heaved sidewalk slab near bus stop"
    assert body["photo"] == {
        "media_type": "image/jpeg",
        "width": 1280,
        "height": 960,
        "suggested_type": "surface_problem",
        "suggested_severity": 4,
        "suggested_confidence": 0.87,
        "modeled": True,
    }

    stored_photo = captured["photo"]
    assert isinstance(stored_photo, ProcessedPhoto)
    assert b"Exif" not in stored_photo.image_bytes
    assert b"PrivateCameraMaker" not in stored_photo.image_bytes
    with Image.open(BytesIO(stored_photo.image_bytes)) as img:
        assert img.getexif().get_ifd(EXIF_GPS_IFD_TAG) == {}
        assert img.size == (1280, 960)


def test_upload_defaults_type_and_severity_to_browser_suggestions_when_omitted() -> (
    None
):
    raw = make_jpeg_with_gps_exif(width=800, height=600)

    def fake_create(
        _session: object, payload: PhotoReportCreate, photo: ProcessedPhoto
    ) -> ReportView:
        return example_photo_report(photo, payload)

    with (
        patch(
            "accessforge_api.reports.report_repository.create_photo_report",
            side_effect=fake_create,
        ),
        TestClient(application()) as client,
    ):
        response = client.post(
            "/reports/photo",
            data={
                "description": "Blocked curb cut",
                "longitude": "-77.0425",
                "latitude": "38.9081",
                "suggested_type": "obstruction",
                "suggested_severity": "3",
                "suggested_confidence": "0.92",
            },
            files={"photo": ("curb.jpg", raw, "image/jpeg")},
        )

    assert response.status_code == 201
    data = response.json()["data"]
    assert data["type"] == "obstruction"
    assert data["severity"] == 3
    assert data["photo"]["suggested_type"] == "obstruction"
    assert data["photo"]["suggested_severity"] == 3
    assert data["photo"]["suggested_confidence"] == 0.92


def test_photo_bytes_and_metadata_are_visible_to_reviewers_only() -> None:
    processed = sanitize_and_resize_photo(
        make_jpeg_with_gps_exif(width=1600, height=1200)
    )
    payload = PhotoReportCreate(
        type=BarrierType.surface_problem,
        description="Confirmed sidewalk crack",
        location=LocationInput(longitude=-122.332, latitude=47.613),
        severity=4,
        suggested_type=BarrierType.surface_problem,
        suggested_severity=4,
        suggested_confidence=0.91,
    )
    report_id = uuid4()
    # Even when confirmed (description becomes public), photo stays reviewer-only.
    confirmed_report = example_photo_report(
        processed, payload, report_id=report_id, state=VerificationStatus.confirmed
    )
    assert redact_for_public(confirmed_report).description == "Confirmed sidewalk crack"
    assert redact_for_public(confirmed_report).photo is None

    with (
        patch(
            "accessforge_api.reports.report_repository.get_report",
            return_value=confirmed_report,
        ),
        patch(
            "accessforge_api.reports.report_repository.list_reports",
            return_value=((confirmed_report,), 1),
        ),
        patch(
            "accessforge_api.reports.report_repository.get_report_photo",
            return_value=(processed.image_bytes, processed.media_type),
        ) as fetch_photo,
        TestClient(reviewer_app()) as client,
    ):
        # Anonymous callers cannot fetch the photo binary or see photo metadata.
        anon_photo = client.get(f"/reports/{report_id}/photo")
        assert anon_photo.status_code == 401
        wrong_key_photo = client.get(
            f"/reports/{report_id}/photo",
            headers={"Authorization": "Bearer wrong-key"},
        )
        assert wrong_key_photo.status_code == 401
        fetch_photo.assert_not_called()

        anon_detail = client.get(f"/reports/{report_id}").json()["data"]
        assert anon_detail["photo"] is None
        anon_list = client.get("/reports").json()["data"]
        assert anon_list[0]["photo"] is None

        # Authenticated reviewer sees both photo metadata and the stripped JPEG bytes.
        auth_headers = {"Authorization": f"Bearer {REVIEWER_KEY}"}
        rev_detail = client.get(f"/reports/{report_id}", headers=auth_headers)
        assert rev_detail.status_code == 200
        assert rev_detail.headers["Cache-Control"] == "private, no-store"
        assert rev_detail.json()["data"]["photo"]["suggested_confidence"] == 0.91

        rev_photo = client.get(f"/reports/{report_id}/photo", headers=auth_headers)
        assert rev_photo.status_code == 200
        assert rev_photo.headers["content-type"] == "image/jpeg"
        assert rev_photo.headers["Cache-Control"] == "private, no-store"
        assert rev_photo.headers["X-Content-Type-Options"] == "nosniff"
        assert rev_photo.content == processed.image_bytes

    with (
        patch(
            "accessforge_api.reports.report_repository.get_report_photo",
            return_value=None,
        ),
        TestClient(reviewer_app()) as client,
    ):
        missing = client.get(
            f"/reports/{uuid4()}/photo",
            headers={"Authorization": f"Bearer {REVIEWER_KEY}"},
        )
        assert missing.status_code == 404


@pytest.mark.parametrize(
    "overrides,photo_bytes,expected_status",
    [
        ({"suggested_confidence": "1.2"}, None, 422),
        ({"suggested_confidence": "-0.01"}, None, 422),
        ({"suggested_severity": "0"}, None, 422),
        ({"suggested_severity": "6"}, None, 422),
        ({"suggested_type": "unknown_barrier"}, None, 422),
        ({"description": "   "}, None, 422),
        ({"longitude": "195.0"}, None, 422),
        ({"latitude": "-95.0"}, None, 422),
        ({}, b"not-a-valid-image", 422),
        ({}, b"", 422),
        ({}, b"x" * (MAX_UPLOAD_BYTES + 10), 413),
    ],
)
def test_upload_validation_rejects_bad_inputs_and_oversized_files(
    overrides: dict[str, str],
    photo_bytes: bytes | None,
    expected_status: int,
) -> None:
    base_form = {
        "description": "Sidewalk issue",
        "longitude": "-122.33",
        "latitude": "47.61",
        "suggested_type": "surface_problem",
        "suggested_severity": "3",
        "suggested_confidence": "0.75",
    }
    raw = make_rgba_png(64, 64) if photo_bytes is None else photo_bytes
    with TestClient(application()) as client:
        response = client.post(
            "/reports/photo",
            data={**base_form, **overrides},
            files={"photo": ("test.jpg", raw, "image/jpeg")},
        )
    assert response.status_code == expected_status
