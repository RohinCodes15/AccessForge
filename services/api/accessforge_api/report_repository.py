"""Transactional report persistence and parameterized, bounded read queries."""

from collections.abc import Sequence
from uuid import UUID

from sqlalchemy import Float, Row, Select, func, select
from sqlalchemy.orm import Session

from .models import Barrier, EvidenceProvenance, Location, Report, ReportPhoto
from .photo_processing import ProcessedPhoto
from .report_schemas import (
    EvidenceView,
    PhotoReportCreate,
    ReportCreate,
    ReportPhotoView,
    ReportSummary,
    ReportView,
)
from .schemas import BarrierType, EvidenceSource, LocationInput, VerificationStatus

# Assumed neutral prior for unverified reports, not an empirically calibrated probability.
UNVERIFIED_PRESENCE_PROBABILITY = 0.5


def report_query(
    barrier_type: BarrierType | None = None, state: VerificationStatus | None = None
) -> Select[Report, Barrier, float, float]:
    statement = (
        select(
            Report,
            Barrier,
            func.ST_X(Location.geom, type_=Float),
            func.ST_Y(Location.geom, type_=Float),
        )
        .join(Barrier, Report.barrier_id == Barrier.id)
        .join(Location, Barrier.location_id == Location.id)
    )
    if barrier_type is not None:
        statement = statement.where(Barrier.type == barrier_type)
    if state is not None:
        statement = statement.where(Barrier.state == state)
    return statement


def _load_photo_views(
    session: Session, report_ids: set[UUID]
) -> dict[UUID, ReportPhotoView]:
    if not report_ids:
        return {}
    photo_rows = session.execute(
        select(
            ReportPhoto.report_id,
            ReportPhoto.media_type,
            ReportPhoto.width,
            ReportPhoto.height,
            ReportPhoto.suggested_type,
            ReportPhoto.suggested_severity,
            ReportPhoto.suggested_confidence,
        ).where(ReportPhoto.report_id.in_(report_ids))
    ).all()
    return {
        report_id: ReportPhotoView(
            media_type=media_type,
            width=width,
            height=height,
            suggested_type=suggested_type,
            suggested_severity=suggested_severity,
            suggested_confidence=suggested_confidence,
        )
        for (
            report_id,
            media_type,
            width,
            height,
            suggested_type,
            suggested_severity,
            suggested_confidence,
        ) in photo_rows
    }


def _views(
    session: Session, rows: Sequence[Row[Report, Barrier, float, float]]
) -> tuple[ReportView, ...]:
    barrier_ids = {row[1].id for row in rows}
    report_ids = {row[0].id for row in rows}
    evidence: dict[UUID, list[EvidenceView]] = {key: [] for key in barrier_ids}
    if barrier_ids:
        records = session.scalars(
            select(EvidenceProvenance)
            .where(EvidenceProvenance.barrier_id.in_(barrier_ids))
            .order_by(EvidenceProvenance.recorded_at, EvidenceProvenance.id)
        )
        for record in records:
            evidence[record.barrier_id].append(
                EvidenceView(
                    source=record.source,
                    source_ref=record.source_ref,
                    source_version=record.source_version,
                    observed_at=record.observed_at,
                    recorded_at=record.recorded_at,
                )
            )
    photos = _load_photo_views(session, report_ids)
    return tuple(
        ReportView(
            id=report.id,
            barrier_id=barrier.id,
            type=barrier.type,
            description=report.description,
            location=LocationInput(longitude=longitude, latitude=latitude),
            severity=barrier.severity,
            state=barrier.state,
            created_at=report.created_at,
            evidence=tuple(evidence[barrier.id]),
            photo=photos.get(report.id),
        )
        for report, barrier, longitude, latitude in rows
    )


def get_report(session: Session, report_id: UUID) -> ReportView | None:
    rows = session.execute(report_query().where(Report.id == report_id)).all()
    views = _views(session, rows)
    return views[0] if views else None


def get_report_photo(session: Session, report_id: UUID) -> tuple[bytes, str] | None:
    """Return stored JPEG bytes and media type for a report photo, if present."""
    row = session.execute(
        select(ReportPhoto.image_bytes, ReportPhoto.media_type).where(
            ReportPhoto.report_id == report_id
        )
    ).first()
    if row is None:
        return None
    return bytes(row[0]), str(row[1])


def list_reports(
    session: Session,
    *,
    page: int,
    limit: int,
    barrier_type: BarrierType | None,
    state: VerificationStatus | None,
) -> tuple[tuple[ReportView, ...], int]:
    statement = report_query(barrier_type, state)
    total = session.scalar(select(func.count()).select_from(statement.subquery()))
    rows = session.execute(
        statement.order_by(Report.created_at.desc(), Report.id.desc())
        .offset((page - 1) * limit)
        .limit(limit)
    ).all()
    return _views(session, rows), int(total or 0)


def summarize_reports(session: Session) -> ReportSummary:
    rows = session.execute(
        select(Barrier.state, Barrier.type, func.count())
        .join(Report, Report.barrier_id == Barrier.id)
        .group_by(Barrier.state, Barrier.type)
    ).all()
    first, last = session.execute(
        select(func.min(Report.created_at), func.max(Report.created_at))
    ).one()
    by_state: dict[VerificationStatus, int] = {}
    by_type: dict[BarrierType, int] = {}
    for state, barrier_type, count in rows:
        by_state[state] = by_state.get(state, 0) + count
        by_type[barrier_type] = by_type.get(barrier_type, 0) + count
    return ReportSummary(
        total=sum(by_state.values()),
        by_state=by_state,
        by_type=by_type,
        first_report_at=first,
        last_report_at=last,
    )


def _insert_report_core(
    session: Session,
    *,
    barrier_type: BarrierType,
    description: str,
    location_input: LocationInput,
    severity: int,
) -> Report:
    location = Location(
        geom=func.ST_SetSRID(
            func.ST_MakePoint(location_input.longitude, location_input.latitude),
            4326,
        )
    )
    session.add(location)
    session.flush()
    barrier = Barrier(
        location_id=location.id,
        type=barrier_type,
        description=description,
        severity=severity,
        state=VerificationStatus.unverified,
        presence_prob=UNVERIFIED_PRESENCE_PROBABILITY,
    )
    session.add(barrier)
    session.flush()
    report = Report(barrier_id=barrier.id, description=description)
    session.add(report)
    session.flush()
    session.add(
        EvidenceProvenance(
            barrier_id=barrier.id,
            source=EvidenceSource.community_report,
            source_ref=str(report.id),
            observed_at=report.created_at,
        )
    )
    session.flush()
    return report


def create_report(session: Session, payload: ReportCreate) -> ReportView:
    with session.begin():
        report = _insert_report_core(
            session,
            barrier_type=payload.type,
            description=payload.description,
            location_input=payload.location,
            severity=payload.severity,
        )
        result = get_report(session, report.id)
        if result is None:
            raise RuntimeError("new report was not readable within its transaction")
    return result


def create_photo_report(
    session: Session, payload: PhotoReportCreate, photo: ProcessedPhoto
) -> ReportView:
    with session.begin():
        report = _insert_report_core(
            session,
            barrier_type=payload.type,
            description=payload.description,
            location_input=payload.location,
            severity=payload.severity,
        )
        session.add(
            ReportPhoto(
                report_id=report.id,
                media_type=photo.media_type,
                width=photo.width,
                height=photo.height,
                image_bytes=photo.image_bytes,
                suggested_type=payload.suggested_type,
                suggested_severity=payload.suggested_severity,
                suggested_confidence=payload.suggested_confidence,
            )
        )
        session.flush()
        result = get_report(session, report.id)
        if result is None:
            raise RuntimeError(
                "new photo report was not readable within its transaction"
            )
    return result
