from datetime import date, datetime, time, timedelta, timezone
from hashlib import sha256
from secrets import token_urlsafe
from zoneinfo import ZoneInfo

from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.models.anonymous_reporter import AnonymousReporter
from app.models.incident import Incident
from app.models.report_quota import ReportQuota
from app.models.user import User


REPORTS_PER_DAY = 2
NEPAL_TIMEZONE = ZoneInfo("Asia/Kathmandu")
ANONYMOUS_TOKEN_BYTES = 32


class DailyReportLimitReached(ValueError):
    def __init__(self, next_allowed_at: datetime) -> None:
        self.next_allowed_at = next_allowed_at
        super().__init__("Daily incident reporting limit reached")


def reporting_day_and_next_allowed_at(now: datetime) -> tuple[date, datetime]:
    nepal_now = now.astimezone(NEPAL_TIMEZONE)
    next_allowed_at = datetime.combine(
        nepal_now.date() + timedelta(days=1),
        time.min,
        tzinfo=NEPAL_TIMEZONE,
    ).astimezone(timezone.utc)
    return nepal_now.date(), next_allowed_at


def resolve_anonymous_reporter(
    db: Session,
    token: str | None,
) -> tuple[AnonymousReporter, str | None]:
    reporter = find_anonymous_reporter(db, token)
    if reporter is not None:
        return reporter, None

    replacement_token = token_urlsafe(ANONYMOUS_TOKEN_BYTES)
    replacement_hash = sha256(replacement_token.encode()).hexdigest()
    db.execute(
        insert(AnonymousReporter)
        .values(token_hash=replacement_hash)
        .on_conflict_do_nothing(index_elements=["token_hash"])
    )
    reporter = find_anonymous_reporter(db, replacement_token)
    if reporter is None:
        raise RuntimeError("Unable to create anonymous reporter identity")
    return reporter, replacement_token


def find_anonymous_reporter(
    db: Session,
    token: str | None,
) -> AnonymousReporter | None:
    token_hash = sha256(token.encode()).hexdigest() if token else None
    return (
        db.scalar(
            select(AnonymousReporter).where(
                AnonymousReporter.token_hash == token_hash,
            )
        )
        if token_hash
        else None
    )


def create_limited_incident(
    db: Session,
    *,
    payload: dict[str, object],
    user: User | None,
    anonymous_reporter: AnonymousReporter | None,
) -> Incident:
    if user is None and anonymous_reporter is None:
        raise ValueError("An authenticated or anonymous reporter is required")

    now = datetime.now(timezone.utc)
    local_date, next_allowed_at = reporting_day_and_next_allowed_at(now)
    if user is not None:
        reporter_key = f"user:{user.id}"
    else:
        reporter_key = f"anonymous:{anonymous_reporter.id}"

    quota_result = db.execute(
        insert(ReportQuota)
        .values(
            reporter_key=reporter_key,
            local_date=local_date,
            report_count=1,
        )
        .on_conflict_do_update(
            constraint="uq_report_quotas_reporter_date",
            set_={"report_count": ReportQuota.report_count + 1},
            where=ReportQuota.report_count < REPORTS_PER_DAY,
        )
        .returning(ReportQuota.report_count)
    )
    count = quota_result.scalar_one_or_none()
    if count is None:
        raise DailyReportLimitReached(next_allowed_at)

    incident = Incident(
        **payload,
        reporter_id=user.id if user is not None else None,
        anonymous_reporter_id=(
            anonymous_reporter.id if anonymous_reporter is not None else None
        ),
        lifecycle_status="reported",
        verification_status="community_reported",
        moderation_status="pending",
    )
    db.add(incident)
    db.commit()
    db.refresh(incident)
    return incident
