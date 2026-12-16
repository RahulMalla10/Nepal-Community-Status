from datetime import date, datetime, time, timedelta, timezone
from typing import Literal
from uuid import UUID
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session, selectinload

from app.core.dependencies import get_admin_user
from app.db.dependencies import get_db
from app.models.admin_audit_log import AdminAuditLog
from app.models.incident import Incident
from app.models.user import User
from app.schemas.admin import (
    AdminAuditLogPage,
    AdminDashboardStats,
    AdminIncidentDetailResponse,
    AdminIncidentResponse,
    AdminIncidentStatusUpdate,
    AdminPaginatedIncidents,
)
from app.schemas.incident import IncidentResponse
from app.services.incidents import InvalidStatusTransition, change_moderation_status


router = APIRouter(prefix="/admin", tags=["administration"])
NEPAL_TIMEZONE = ZoneInfo("Asia/Kathmandu")
MODERATION_STATUSES = ("pending", "verified", "resolved")


def _admin_incident(incident: Incident) -> AdminIncidentResponse:
    return AdminIncidentResponse(
        **IncidentResponse.model_validate(incident).model_dump(),
        reporter_type=(
            "registered" if incident.reporter_id is not None else "anonymous"
        ),
        reporter_reference=(
            str(incident.reporter_id)
            if incident.reporter_id is not None
            else (
                f"anonymous:{incident.anonymous_reporter_id}"
                if incident.anonymous_reporter_id
                else "anonymous:legacy"
            )
        ),
    )


def _date_range(
    date_from: date | None,
    date_to: date | None,
) -> tuple[datetime | None, datetime | None]:
    start = (
        datetime.combine(date_from, time.min, tzinfo=NEPAL_TIMEZONE).astimezone(
            timezone.utc
        )
        if date_from
        else None
    )
    end = (
        datetime.combine(
            date_to + timedelta(days=1),
            time.min,
            tzinfo=NEPAL_TIMEZONE,
        ).astimezone(timezone.utc)
        if date_to
        else None
    )
    return start, end


def _incident_query(
    *,
    report_status: str,
    date_from: date | None,
    date_to: date | None,
    search: str | None,
):
    statement = select(Incident).options(selectinload(Incident.media))
    if report_status != "all":
        statement = statement.where(Incident.moderation_status == report_status)
    start, end = _date_range(date_from, date_to)
    if start:
        statement = statement.where(Incident.created_at >= start)
    if end:
        statement = statement.where(Incident.created_at < end)
    if search:
        match = f"%{search.strip()}%"
        statement = statement.where(
            or_(
                Incident.title.ilike(match),
                Incident.description.ilike(match),
                Incident.district.ilike(match),
                Incident.municipality.ilike(match),
                Incident.locality.ilike(match),
            )
        )
    return statement


@router.get("/dashboard/stats", response_model=AdminDashboardStats)
def dashboard_stats(
    _: User = Depends(get_admin_user),
    db: Session = Depends(get_db),
) -> AdminDashboardStats:
    totals = {
        report_status: db.scalar(
            select(func.count())
            .select_from(Incident)
            .where(Incident.moderation_status == report_status)
        )
        or 0
        for report_status in MODERATION_STATUSES
    }
    nepal_today = datetime.now(NEPAL_TIMEZONE).date()
    start, end = _date_range(nepal_today, nepal_today)
    reports_today = (
        db.scalar(
            select(func.count())
            .select_from(Incident)
            .where(Incident.created_at >= start, Incident.created_at < end)
        )
        or 0
    )
    return AdminDashboardStats(
        total_reports=sum(totals.values()),
        pending_incidents=totals["pending"],
        verified_incidents=totals["verified"],
        resolved_incidents=totals["resolved"],
        reports_submitted_today=reports_today,
    )


@router.get("/incidents", response_model=AdminPaginatedIncidents)
def list_admin_incidents(
    report_status: Literal["all", "pending", "verified", "resolved"] = Query(
        default="pending",
        alias="status",
    ),
    date_from: date | None = None,
    date_to: date | None = None,
    search: str | None = Query(default=None, max_length=200),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    _: User = Depends(get_admin_user),
    db: Session = Depends(get_db),
) -> AdminPaginatedIncidents:
    if date_from and date_to and date_from > date_to:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="date_from must not be after date_to",
        )
    statement = _incident_query(
        report_status=report_status,
        date_from=date_from,
        date_to=date_to,
        search=search,
    )
    total = (
        db.scalar(select(func.count()).select_from(statement.order_by(None).subquery()))
        or 0
    )
    incidents = list(
        db.scalars(
            statement.order_by(Incident.created_at.desc())
            .offset((page - 1) * page_size)
            .limit(page_size)
        ).all()
    )
    return AdminPaginatedIncidents(
        items=[_admin_incident(incident) for incident in incidents],
        total=total,
        page=page,
        page_size=page_size,
        total_pages=(total + page_size - 1) // page_size,
    )


@router.get(
    "/incidents/{incident_id}",
    response_model=AdminIncidentDetailResponse,
)
def get_admin_incident(
    incident_id: UUID,
    _: User = Depends(get_admin_user),
    db: Session = Depends(get_db),
) -> AdminIncidentDetailResponse:
    incident = db.scalar(
        select(Incident)
        .where(Incident.id == incident_id)
        .options(
            selectinload(Incident.updates),
            selectinload(Incident.confirmations),
            selectinload(Incident.media),
        )
    )
    if incident is None:
        raise HTTPException(status_code=404, detail="Incident not found")
    return AdminIncidentDetailResponse(
        **IncidentResponse.model_validate(incident).model_dump(),
        updates=incident.updates,
        confirmation_count=len(incident.confirmations),
        media=[
            {
                "id": str(media.id),
                "kind": media.kind,
                "url": f"/media/{media.stored_name}",
                "content_type": media.content_type,
                "original_name": media.original_name,
                "size_bytes": media.size_bytes,
            }
            for media in sorted(incident.media, key=lambda item: item.created_at)
        ],
        reporter_type=(
            "registered" if incident.reporter_id is not None else "anonymous"
        ),
        reporter_reference=(
            str(incident.reporter_id)
            if incident.reporter_id is not None
            else (
                f"anonymous:{incident.anonymous_reporter_id}"
                if incident.anonymous_reporter_id
                else "anonymous:legacy"
            )
        ),
        verified_by_id=incident.verified_by_id,
        verified_at=incident.verified_at,
        resolved_by_id=incident.resolved_by_id,
        resolved_at=incident.resolved_at,
    )


@router.patch(
    "/incidents/{incident_id}/status",
    response_model=AdminIncidentDetailResponse,
)
def update_admin_incident_status(
    incident_id: UUID,
    payload: AdminIncidentStatusUpdate,
    admin: User = Depends(get_admin_user),
    db: Session = Depends(get_db),
) -> AdminIncidentDetailResponse:
    incident = db.scalar(
        select(Incident)
        .where(Incident.id == incident_id)
        .with_for_update()
        .options(
            selectinload(Incident.updates),
            selectinload(Incident.confirmations),
            selectinload(Incident.media),
        )
    )
    if incident is None:
        raise HTTPException(status_code=404, detail="Incident not found")
    try:
        change_moderation_status(
            db,
            incident,
            admin.id,
            payload.new_status,
            payload.note,
        )
    except InvalidStatusTransition as error:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=str(error),
        ) from error
    db.refresh(incident)
    db.expire(incident, ["updates"])
    return get_admin_incident(incident_id, admin, db)


@router.get("/audit-logs", response_model=AdminAuditLogPage)
def list_audit_logs(
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=50, ge=1, le=100),
    incident_id: UUID | None = None,
    _: User = Depends(get_admin_user),
    db: Session = Depends(get_db),
) -> AdminAuditLogPage:
    statement = select(AdminAuditLog)
    if incident_id:
        statement = statement.where(AdminAuditLog.incident_id == incident_id)
    total = db.scalar(select(func.count()).select_from(statement.subquery())) or 0
    logs = list(
        db.scalars(
            statement.order_by(AdminAuditLog.created_at.desc())
            .offset((page - 1) * page_size)
            .limit(page_size)
        ).all()
    )
    return AdminAuditLogPage(
        items=logs,
        total=total,
        page=page,
        page_size=page_size,
    )
