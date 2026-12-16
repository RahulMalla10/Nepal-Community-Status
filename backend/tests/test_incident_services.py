from app.db.session import SessionLocal
from app.models.confirmation import Confirmation
from app.models.incident import Incident
from app.models.incident_update import IncidentUpdate
from app.models.user import User
from app.services.incidents import (
    ConfirmationAlreadyExists,
    InvalidStatusTransition,
    add_confirmation,
    change_lifecycle,
)


def test_lifecycle_history_and_duplicate_confirmation() -> None:
    with SessionLocal() as db:
        actor = User(
            email="service-test@example.invalid",
            password_hash="not-a-real-password-hash",
            display_name="Service Test",
            role="admin",
        )
        incident = Incident(
            title="Service test incident",
            description="Fictional incident for lifecycle and confirmation tests.",
            category="road",
            district="Test District",
            municipality="Test Municipality",
            ward=4,
            locality="Test Locality",
            lifecycle_status="reported",
            verification_status="community_reported",
            reporter_id=None,
        )
        db.add(actor)
        db.add(incident)
        db.flush()

        try:
            update = change_lifecycle(
                db,
                incident,
                actor.id,
                "confirmed",
                "Fictional test community confirmation",
            )
            assert update.previous_status == "reported"
            assert update.new_status == "confirmed"
            assert incident.lifecycle_status == "confirmed"

            try:
                change_lifecycle(
                    db,
                    incident,
                    actor.id,
                    "reported",
                    "Invalid backwards transition",
                )
            except InvalidStatusTransition:
                pass
            else:
                raise AssertionError("Invalid lifecycle transition was accepted")

            add_confirmation(db, incident, actor.id)
            try:
                add_confirmation(db, incident, actor.id)
            except ConfirmationAlreadyExists:
                pass
            else:
                raise AssertionError("Duplicate confirmation was accepted")
        finally:
            db.query(Confirmation).filter(
                Confirmation.incident_id == incident.id
            ).delete(synchronize_session=False)
            db.query(IncidentUpdate).filter(
                IncidentUpdate.incident_id == incident.id
            ).delete(synchronize_session=False)
            db.delete(incident)
            db.delete(actor)
            db.commit()
