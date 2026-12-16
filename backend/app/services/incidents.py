from datetime import datetime, timezone
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models.confirmation import Confirmation
from app.models.incident import Incident
from app.models.incident_update import IncidentUpdate
from app.models.admin_audit_log import AdminAuditLog


ALLOWED_TRANSITIONS: dict[str, set[str]] = {
    "reported": {"confirmed", "rejected"},
    "confirmed": {"being_fixed", "rejected"},
    "being_fixed": {"resolved", "reopened"},
    "resolved": {"reopened"},
    "reopened": {"confirmed", "being_fixed", "rejected"},
    "rejected": {"reopened"},
}


class InvalidStatusTransition(ValueError):
    pass


class ConfirmationAlreadyExists(ValueError):
    pass


def change_moderation_status(
    db: Session,
    incident: Incident,
    actor_id: UUID,
    new_status: str,
    note: str | None,
) -> AdminAuditLog:
    allowed_transitions = {
        "pending": "verified",
        "verified": "resolved",
    }
    if allowed_transitions.get(incident.moderation_status) != new_status:
        raise InvalidStatusTransition(
            f"{incident.moderation_status} cannot transition to {new_status}"
        )

    previous_status = incident.moderation_status
    now = datetime.now(timezone.utc)
    incident.moderation_status = new_status
    if new_status == "verified":
        incident.lifecycle_status = "confirmed"
        incident.verification_status = "officially_verified"
        incident.verified_by_id = actor_id
        incident.verified_at = now
    else:
        incident.lifecycle_status = "resolved"
        incident.resolved_by_id = actor_id
        incident.resolved_at = now

    reason = f"An administrator marked the report {new_status}."
    db.add(
        IncidentUpdate(
            incident_id=incident.id,
            user_id=actor_id,
            previous_status=previous_status,
            new_status=new_status,
            reason=reason,
        )
    )
    audit_log = AdminAuditLog(
        admin_user_id=actor_id,
        incident_id=incident.id,
        action="status_change",
        previous_status=previous_status,
        new_status=new_status,
        note=note,
    )
    db.add(audit_log)
    db.commit()
    db.refresh(audit_log)
    return audit_log


def change_lifecycle(
    db: Session,
    incident: Incident,
    actor_id: UUID,
    new_status: str,
    reason: str,
) -> IncidentUpdate:
    if new_status not in ALLOWED_TRANSITIONS.get(incident.lifecycle_status, set()):
        raise InvalidStatusTransition(
            f"{incident.lifecycle_status} cannot transition to {new_status}"
        )

    update = IncidentUpdate(
        incident_id=incident.id,
        user_id=actor_id,
        previous_status=incident.lifecycle_status,
        new_status=new_status,
        reason=reason,
    )
    incident.lifecycle_status = new_status
    db.add(update)
    db.commit()
    db.refresh(update)
    return update


def add_confirmation(
    db: Session,
    incident: Incident,
    user_id: UUID,
) -> Confirmation:
    existing = db.scalar(
        select(Confirmation).where(
            Confirmation.incident_id == incident.id,
            Confirmation.user_id == user_id,
        )
    )
    if existing is not None:
        raise ConfirmationAlreadyExists("This user has already confirmed this incident")

    confirmation = Confirmation(
        incident_id=incident.id,
        user_id=user_id,
    )
    db.add(confirmation)
    try:
        db.commit()
    except IntegrityError as error:
        db.rollback()
        raise ConfirmationAlreadyExists(
            "This user has already confirmed this incident"
        ) from error
    db.refresh(confirmation)
    return confirmation
