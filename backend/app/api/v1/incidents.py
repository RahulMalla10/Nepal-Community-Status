from typing import Literal
from uuid import UUID
from pathlib import Path
from shutil import copyfileobj
from uuid import uuid4

from fastapi import (
    APIRouter,
    Cookie,
    Depends,
    File,
    Header,
    HTTPException,
    Query,
    Request,
    Response,
    UploadFile,
    status,
)
from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from app.db.dependencies import get_db
from app.core.dependencies import (
    get_admin_user,
    get_current_user,
    get_optional_current_user,
)
from app.models.incident import Incident
from app.models.user import User
from app.services.incidents import (
    ConfirmationAlreadyExists,
    InvalidStatusTransition,
    add_confirmation,
    change_moderation_status,
)
from app.schemas.incident import (
    IncidentCreate,
    IncidentDetailResponse,
    IncidentMediaPreview,
    IncidentPatch,
    IncidentResponse,
    IncidentSummary,
    PaginatedIncidents,
    IncidentStatusUpdate,
    ResolveRequest,
)
from app.models.incident_media import IncidentMedia
from app.core.config import settings
from app.core.limiter import limiter
from app.services.reporting import (
    DailyReportLimitReached,
    create_limited_incident,
    find_anonymous_reporter,
    resolve_anonymous_reporter,
)


router = APIRouter(prefix="/incidents", tags=["incidents"])

IMAGE_TYPES = {
    "image/jpeg",
    "image/png",
    "image/webp",
    "image/gif",
    "image/heic",
    "image/heif",
}
VIDEO_TYPES = {
    "video/mp4",
    "video/webm",
    "video/quicktime",
    "video/x-m4v",
}
MAX_PHOTOS = 10
MAX_VIDEOS = 5
MAX_PHOTO_BYTES = 15 * 1024 * 1024
MAX_VIDEO_BYTES = 100 * 1024 * 1024


@router.get("/summary", response_model=IncidentSummary)
def incident_summary(db: Session = Depends(get_db)) -> IncidentSummary:
    active_count = (
        db.scalar(
            select(func.count())
            .select_from(Incident)
            .where(Incident.moderation_status == "verified")
        )
        or 0
    )
    resolved_count = (
        db.scalar(
            select(func.count())
            .select_from(Incident)
            .where(Incident.moderation_status == "resolved")
        )
        or 0
    )
    recent = list(
        db.scalars(
            select(Incident)
            .where(
                Incident.moderation_status.in_(["pending", "verified", "resolved"])
            )
            .order_by(Incident.updated_at.desc())
            .limit(5)
        ).all()
    )
    return IncidentSummary(
        active_count=active_count,
        resolved_count=resolved_count,
        recent_incidents=recent,
    )


@router.get("", response_model=PaginatedIncidents)
def list_incidents(
    district: str | None = Query(default=None, max_length=100),
    municipality: str | None = Query(default=None, max_length=100),
    ward: int | None = Query(default=None, ge=1, le=33),
    locality: str | None = Query(default=None, max_length=200),
    category: str | None = Query(default=None, max_length=50),
    lifecycle_status: str | None = Query(default=None, max_length=20),
    sort: Literal["recent_activity"] = "recent_activity",
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    db: Session = Depends(get_db),
) -> PaginatedIncidents:
    statement = (
        select(Incident)
        .options(selectinload(Incident.media))
    )
    if district is not None:
        statement = statement.where(Incident.district.ilike(district))
    if municipality is not None:
        statement = statement.where(Incident.municipality.ilike(municipality))
    if ward is not None:
        statement = statement.where(Incident.ward == ward)
    if locality is not None:
        statement = statement.where(Incident.locality.ilike(f"%{locality}%"))
    if category is not None:
        statement = statement.where(Incident.category == category)
    if lifecycle_status is not None:
        statement = statement.where(Incident.lifecycle_status == lifecycle_status)

    count_statement = select(func.count()).select_from(statement.subquery())
    total = db.scalar(count_statement) or 0
    statement = statement.order_by(Incident.updated_at.desc())
    statement = statement.offset((page - 1) * page_size).limit(page_size)
    incidents = list(db.scalars(statement).all())
    total_pages = (total + page_size - 1) // page_size
    items = []
    for incident in incidents:
        response = IncidentResponse.model_validate(incident)
        preview = min(
            incident.media,
            key=lambda media: media.created_at,
            default=None,
        )
        if preview is not None:
            response.media_preview = IncidentMediaPreview(
                kind=preview.kind,
                url=f"/media/{preview.stored_name}",
                content_type=preview.content_type,
                original_name=preview.original_name,
            )
        items.append(response)

    return PaginatedIncidents(
        items=items,
        total=total,
        page=page,
        page_size=page_size,
        total_pages=total_pages,
    )


@router.get("/{incident_id}", response_model=IncidentDetailResponse)
def get_incident(
    incident_id: UUID,
    db: Session = Depends(get_db),
) -> IncidentDetailResponse:
    incident = db.get(Incident, incident_id)
    if incident is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Incident not found",
        )
    updates = sorted(
        incident.updates,
        key=lambda update: update.created_at,
        reverse=True,
    )
    return IncidentDetailResponse(
        **IncidentResponse.model_validate(incident).model_dump(),
        updates=updates,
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
            for media in sorted(
                incident.media,
                key=lambda item: item.created_at,
            )
        ],
    )


@router.post("", response_model=IncidentResponse, status_code=status.HTTP_201_CREATED)
@limiter.limit("20/hour")
def create_incident(
    request: Request,
    response: Response,
    payload: IncidentCreate,
    native_reporter_token: str | None = Header(
        default=None,
        alias="X-Anonymous-Reporter-Token",
    ),
    anonymous_token: str | None = Cookie(
        default=None,
        alias=settings.anonymous_report_cookie_name,
    ),
    user: User | None = Depends(get_optional_current_user),
    db: Session = Depends(get_db),
) -> Incident:
    anonymous_reporter = None
    replacement_token = None
    if user is None:
        if native_reporter_token is not None:
            anonymous_reporter = find_anonymous_reporter(db, native_reporter_token)
            if anonymous_reporter is None:
                raise HTTPException(
                    status_code=status.HTTP_401_UNAUTHORIZED,
                    detail="Anonymous reporting session is invalid. Start a new session.",
                )
        else:
            anonymous_reporter, replacement_token = resolve_anonymous_reporter(
                db,
                anonymous_token,
            )
        if replacement_token is not None:
            response.set_cookie(
                key=settings.anonymous_report_cookie_name,
                value=replacement_token,
                httponly=True,
                secure=settings.environment == "production",
                samesite="lax",
                max_age=60 * 60 * 24 * 365,
                path="/",
            )
    try:
        return create_limited_incident(
            db,
            payload=payload.model_dump(),
            user=user,
            anonymous_reporter=anonymous_reporter,
        )
    except DailyReportLimitReached as error:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail={
                "message": str(error),
                "next_allowed_at": error.next_allowed_at.isoformat(),
            },
            headers={"Retry-After": str(60 * 60 * 24)},
        ) from error


@router.post("/{incident_id}/media", status_code=status.HTTP_201_CREATED)
def upload_incident_media(
    incident_id: UUID,
    files: list[UploadFile] = File(...),
    native_reporter_token: str | None = Header(
        default=None,
        alias="X-Anonymous-Reporter-Token",
    ),
    anonymous_token: str | None = Cookie(
        default=None,
        alias=settings.anonymous_report_cookie_name,
    ),
    user: User | None = Depends(get_optional_current_user),
    db: Session = Depends(get_db),
) -> dict[str, list[dict[str, str]]]:
    incident = db.get(Incident, incident_id)
    if incident is None:
        raise HTTPException(status_code=404, detail="Incident not found")
    if user is not None:
        is_reporter = incident.reporter_id == user.id
    else:
        token = (
            native_reporter_token
            if native_reporter_token is not None
            else anonymous_token
        )
        anonymous_reporter = find_anonymous_reporter(db, token)
        is_reporter = (
            anonymous_reporter is not None
            and incident.anonymous_reporter_id == anonymous_reporter.id
        )
    if not is_reporter:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only the incident reporter may upload its media",
        )
    if len(files) == 0:
        raise HTTPException(status_code=400, detail="At least one file is required")
    if len(files) > MAX_PHOTOS:
        raise HTTPException(status_code=400, detail="At most 10 files are allowed")

    existing_media = list(incident.media)
    photo_count = sum(media.kind == "photo" for media in existing_media)
    video_count = sum(media.kind == "video" for media in existing_media)
    media_root = Path(settings.media_root)
    media_root.mkdir(parents=True, exist_ok=True)
    uploaded: list[dict[str, str]] = []

    for upload in files:
        content_type = (upload.content_type or "").lower()
        if content_type in IMAGE_TYPES:
            kind = "photo"
            if photo_count >= MAX_PHOTOS:
                raise HTTPException(
                    status_code=400, detail="At most 10 photos are allowed"
                )
            photo_count += 1
            max_bytes = MAX_PHOTO_BYTES
        elif content_type in VIDEO_TYPES:
            kind = "video"
            if video_count >= MAX_VIDEOS:
                raise HTTPException(
                    status_code=400, detail="At most 5 videos are allowed"
                )
            video_count += 1
            max_bytes = MAX_VIDEO_BYTES
        else:
            raise HTTPException(
                status_code=415,
                detail=f"Unsupported media type: {content_type or 'unknown'}",
            )

        upload.file.seek(0, 2)
        size_bytes = upload.file.tell()
        upload.file.seek(0)
        if size_bytes > max_bytes:
            raise HTTPException(
                status_code=413,
                detail=f"{kind.title()} exceeds its maximum size",
            )

        extension = Path(upload.filename or "").suffix[:12].lower()
        stored_name = f"{uuid4().hex}{extension}"
        target = media_root / stored_name
        with target.open("xb") as destination:
            copyfileobj(upload.file, destination)

        media = IncidentMedia(
            incident_id=incident.id,
            kind=kind,
            original_name=(upload.filename or stored_name)[:255],
            stored_name=stored_name,
            content_type=content_type,
            size_bytes=size_bytes,
        )
        db.add(media)
        uploaded.append(
            {
                "kind": kind,
                "url": f"/media/{stored_name}",
                "original_name": media.original_name,
            }
        )

    db.commit()
    return {"files": uploaded}


@router.patch("/{incident_id}", response_model=IncidentResponse)
def update_incident(
    incident_id: UUID,
    payload: IncidentPatch,
    db: Session = Depends(get_db),
    moderator: User = Depends(get_admin_user),
) -> Incident:
    incident = db.get(Incident, incident_id)
    if incident is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Incident not found",
        )

    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(incident, field, value)
    db.commit()
    db.refresh(incident)
    return incident


@router.post("/{incident_id}/confirm", status_code=status.HTTP_201_CREATED)
def confirm_incident(
    incident_id: UUID,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict[str, str]:
    incident = db.get(Incident, incident_id)
    if incident is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Incident not found",
        )
    try:
        add_confirmation(db, incident, user.id)
    except ConfirmationAlreadyExists as error:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=str(error),
        ) from error
    return {"status": "confirmed"}


@router.post("/{incident_id}/updates", response_model=IncidentResponse)
def update_lifecycle(
    incident_id: UUID,
    payload: IncidentStatusUpdate,
    db: Session = Depends(get_db),
    moderator: User = Depends(get_admin_user),
) -> Incident:
    incident = db.get(Incident, incident_id)
    if incident is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Incident not found",
        )
    target_status = {
        "confirmed": "verified",
        "resolved": "resolved",
    }.get(payload.new_status)
    if target_status is None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Use pending, verified, or resolved moderation status transitions",
        )
    try:
        change_moderation_status(
            db,
            incident,
            moderator.id,
            target_status,
            payload.reason,
        )
    except InvalidStatusTransition as error:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=str(error),
        ) from error
    db.refresh(incident)
    return incident


@router.post("/{incident_id}/resolve", response_model=IncidentResponse)
def resolve_incident(
    incident_id: UUID,
    payload: ResolveRequest,
    db: Session = Depends(get_db),
    moderator: User = Depends(get_admin_user),
) -> Incident:
    incident = db.get(Incident, incident_id)
    if incident is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Incident not found",
        )
    try:
        change_moderation_status(
            db,
            incident,
            moderator.id,
            "resolved",
            payload.reason,
        )
    except InvalidStatusTransition as error:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=str(error),
        ) from error
    db.refresh(incident)
    return incident
