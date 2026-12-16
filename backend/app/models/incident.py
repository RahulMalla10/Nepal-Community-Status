from decimal import Decimal
from typing import TYPE_CHECKING, Optional
from uuid import UUID

from datetime import datetime

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, Numeric, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, TimestampMixin, UUIDPrimaryKeyMixin

if TYPE_CHECKING:
    from app.models.confirmation import Confirmation
    from app.models.incident_update import IncidentUpdate
    from app.models.user import User
    from app.models.incident_media import IncidentMedia
    from app.models.anonymous_reporter import AnonymousReporter


class Incident(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    __tablename__ = "incidents"
    __table_args__ = (
        CheckConstraint("ward BETWEEN 1 AND 33", name="ck_incidents_ward"),
        CheckConstraint(
            "lifecycle_status IN ('reported', 'confirmed', 'being_fixed', 'resolved', 'reopened', 'rejected')",
            name="ck_incidents_lifecycle_status",
        ),
        CheckConstraint(
            "verification_status IN ('community_reported', 'community_confirmed', 'officially_verified')",
            name="ck_incidents_verification_status",
        ),
        CheckConstraint(
            "moderation_status IN ('pending', 'verified', 'resolved')",
            name="ck_incidents_moderation_status",
        ),
    )

    title: Mapped[str] = mapped_column(String(200), nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    category: Mapped[str] = mapped_column(String(50), nullable=False, index=True)
    district: Mapped[str] = mapped_column(String(100), nullable=False, index=True)
    municipality: Mapped[str] = mapped_column(String(100), nullable=False, index=True)
    ward: Mapped[int] = mapped_column(nullable=False)
    locality: Mapped[str] = mapped_column(String(200), nullable=False)
    latitude: Mapped[Optional[Decimal]] = mapped_column(Numeric(9, 6))
    longitude: Mapped[Optional[Decimal]] = mapped_column(Numeric(9, 6))
    lifecycle_status: Mapped[str] = mapped_column(
        String(20),
        nullable=False,
        default="reported",
        index=True,
    )
    verification_status: Mapped[str] = mapped_column(
        String(30),
        nullable=False,
        default="community_reported",
    )
    moderation_status: Mapped[str] = mapped_column(
        String(20),
        nullable=False,
        default="pending",
        index=True,
    )
    verified_by_id: Mapped[Optional[UUID]] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    verified_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )
    resolved_by_id: Mapped[Optional[UUID]] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    resolved_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )
    reporter_id: Mapped[Optional[UUID]] = mapped_column(
        ForeignKey("users.id", ondelete="RESTRICT"),
        nullable=True,
    )
    anonymous_reporter_id: Mapped[Optional[UUID]] = mapped_column(
        ForeignKey("anonymous_reporters.id", ondelete="RESTRICT"),
        nullable=True,
    )

    reporter: Mapped["User"] = relationship(
        back_populates="incidents",
        foreign_keys=[reporter_id],
    )
    anonymous_reporter: Mapped[Optional["AnonymousReporter"]] = relationship(
        back_populates="incidents",
    )
    updates: Mapped[list["IncidentUpdate"]] = relationship(
        back_populates="incident",
        cascade="all, delete-orphan",
    )
    confirmations: Mapped[list["Confirmation"]] = relationship(
        back_populates="incident",
        cascade="all, delete-orphan",
    )
    media: Mapped[list["IncidentMedia"]] = relationship(
        back_populates="incident",
        cascade="all, delete-orphan",
    )
