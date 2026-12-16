from datetime import date

from sqlalchemy import CheckConstraint, Date, Integer, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, TimestampMixin, UUIDPrimaryKeyMixin


class ReportQuota(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    __tablename__ = "report_quotas"
    __table_args__ = (
        UniqueConstraint(
            "reporter_key",
            "local_date",
            name="uq_report_quotas_reporter_date",
        ),
        CheckConstraint("report_count BETWEEN 1 AND 2", name="ck_report_quota_count"),
    )

    reporter_key: Mapped[str] = mapped_column(String(80), nullable=False)
    local_date: Mapped[date] = mapped_column(Date, nullable=False)
    report_count: Mapped[int] = mapped_column(Integer, nullable=False)
