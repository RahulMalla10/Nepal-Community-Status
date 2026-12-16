from typing import TYPE_CHECKING

from sqlalchemy import String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, TimestampMixin, UUIDPrimaryKeyMixin

if TYPE_CHECKING:
    from app.models.incident import Incident


class AnonymousReporter(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    __tablename__ = "anonymous_reporters"
    __table_args__ = (
        UniqueConstraint("token_hash", name="uq_anonymous_reporters_token_hash"),
    )

    token_hash: Mapped[str] = mapped_column(String(64), nullable=False)

    incidents: Mapped[list["Incident"]] = relationship(
        back_populates="anonymous_reporter",
    )
