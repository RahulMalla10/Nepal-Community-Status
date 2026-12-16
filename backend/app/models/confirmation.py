from typing import TYPE_CHECKING

from uuid import UUID

from sqlalchemy import ForeignKey, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, TimestampMixin, UUIDPrimaryKeyMixin

if TYPE_CHECKING:
    from app.models.incident import Incident


class Confirmation(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    __tablename__ = "incident_confirmations"
    __table_args__ = (
        UniqueConstraint(
            "incident_id",
            "user_id",
            name="uq_incident_confirmations_incident_user",
        ),
    )

    incident_id: Mapped[UUID] = mapped_column(
        ForeignKey("incidents.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    user_id: Mapped[UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )

    incident: Mapped["Incident"] = relationship(back_populates="confirmations")
