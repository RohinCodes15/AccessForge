"""Anonymous report submission (JSON or EXIF-stripped photo) and role-gated reads."""

from typing import Annotated
from uuid import UUID

from fastapi import (
    APIRouter,
    Depends,
    File,
    Form,
    HTTPException,
    Query,
    Response,
    UploadFile,
)
from fastapi.exceptions import RequestValidationError
from pydantic import ValidationError
from sqlalchemy.orm import Session

from . import report_repository
from .auth import MaybeReviewer, Reviewer
from .database import get_session
from .photo_processing import (
    MAX_UPLOAD_BYTES,
    InvalidPhotoError,
    PhotoTooLargeError,
    sanitize_and_resize_photo,
)
from .pilot_plans import request_refresh
from .report_limits import limit_submission
from .report_schemas import (
    DEFAULT_PAGE_SIZE,
    MAX_PAGE,
    MAX_PAGE_SIZE,
    PhotoReportCreate,
    ReportCreate,
    ReportSummary,
    ReportView,
    redact_for_public,
)
from .responses import Envelope
from .schemas import BarrierType, LocationInput, VerificationStatus

router = APIRouter(prefix="/reports", tags=["reports"])
DatabaseSession = Annotated[Session, Depends(get_session)]


@router.post(
    "",
    status_code=201,
    response_model=Envelope[ReportView],
    dependencies=[Depends(limit_submission)],
)
def submit_report(
    payload: ReportCreate, session: DatabaseSession, response: Response
) -> Envelope[ReportView]:
    report = report_repository.create_report(session, payload)
    request_refresh()  # the new barrier enters the pilot plans on the next refresh
    response.headers["Location"] = f"/reports/{report.id}"
    return Envelope(data=report)


@router.post(
    "/photo",
    status_code=201,
    response_model=Envelope[ReportView],
    dependencies=[Depends(limit_submission)],
)
async def submit_photo_report(
    session: DatabaseSession,
    response: Response,
    photo: Annotated[UploadFile, File()],
    description: Annotated[str, Form()],
    longitude: Annotated[float, Form()],
    latitude: Annotated[float, Form()],
    suggested_type: Annotated[BarrierType, Form()],
    suggested_severity: Annotated[int, Form()],
    suggested_confidence: Annotated[float, Form()],
    barrier_type: Annotated[BarrierType | None, Form(alias="type")] = None,
    severity: Annotated[int | None, Form()] = None,
) -> Envelope[ReportView]:
    try:
        raw_bytes = await photo.read(MAX_UPLOAD_BYTES + 1)
    finally:
        await photo.close()

    try:
        payload = PhotoReportCreate(
            type=barrier_type if barrier_type is not None else suggested_type,
            description=description,
            location=LocationInput(longitude=longitude, latitude=latitude),
            severity=severity if severity is not None else suggested_severity,
            suggested_type=suggested_type,
            suggested_severity=suggested_severity,
            suggested_confidence=suggested_confidence,
        )
    except ValidationError as error:
        raise RequestValidationError(error.errors()) from error

    try:
        processed = sanitize_and_resize_photo(raw_bytes)
    except PhotoTooLargeError as error:
        raise HTTPException(413) from error
    except InvalidPhotoError as error:
        raise RequestValidationError(
            [{"loc": ("body", "photo"), "msg": str(error), "type": "value_error"}]
        ) from error

    report = report_repository.create_photo_report(session, payload, processed)
    request_refresh()
    response.headers["Location"] = f"/reports/{report.id}"
    response.headers["Cache-Control"] = "private, no-store"
    return Envelope(data=report)


def _visible(
    report: ReportView, reviewer: UUID | None, response: Response
) -> ReportView:
    if reviewer is None:
        return redact_for_public(report)
    # Reviewer responses carry unmoderated text and photo metadata; keep out of caches.
    response.headers["Cache-Control"] = "private, no-store"
    return report


@router.get("", response_model=Envelope[tuple[ReportView, ...]])
def get_reports(
    session: DatabaseSession,
    reviewer: MaybeReviewer,
    response: Response,
    page: Annotated[int, Query(ge=1, le=MAX_PAGE)] = 1,
    limit: Annotated[int, Query(ge=1, le=MAX_PAGE_SIZE)] = DEFAULT_PAGE_SIZE,
    barrier_type: Annotated[BarrierType | None, Query(alias="type")] = None,
    state: VerificationStatus | None = None,
) -> Envelope[tuple[ReportView, ...]]:
    reports, total = report_repository.list_reports(
        session, page=page, limit=limit, barrier_type=barrier_type, state=state
    )
    visible = tuple(_visible(report, reviewer, response) for report in reports)
    return Envelope(data=visible, meta={"page": page, "limit": limit, "total": total})


# Declared before /{report_id} so "summary" is never parsed as a report ID.
@router.get("/summary", response_model=Envelope[ReportSummary])
def get_summary(session: DatabaseSession) -> Envelope[ReportSummary]:
    return Envelope(data=report_repository.summarize_reports(session))


@router.get("/{report_id}", response_model=Envelope[ReportView])
def get_report(
    report_id: UUID,
    session: DatabaseSession,
    reviewer: MaybeReviewer,
    response: Response,
) -> Envelope[ReportView]:
    report = report_repository.get_report(session, report_id)
    if report is None:
        raise HTTPException(404)
    return Envelope(data=_visible(report, reviewer, response))


@router.get("/{report_id}/photo")
def get_report_photo(
    report_id: UUID,
    reviewer: Reviewer,
    session: DatabaseSession,
) -> Response:
    del reviewer  # dependency enforces reviewer authentication
    stored = report_repository.get_report_photo(session, report_id)
    if stored is None:
        raise HTTPException(404)
    image_bytes, media_type = stored
    return Response(
        content=image_bytes,
        media_type=media_type,
        headers={
            "Cache-Control": "private, no-store",
            "X-Content-Type-Options": "nosniff",
            "Cross-Origin-Resource-Policy": "same-origin",
        },
    )
