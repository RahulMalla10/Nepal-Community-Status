from concurrent.futures import ThreadPoolExecutor
from unittest.mock import Mock
from uuid import uuid4

from fastapi.testclient import TestClient
from sqlalchemy import delete, select

from app.db.session import SessionLocal
from app.main import app
from app.models.admin_audit_log import AdminAuditLog
from app.models.anonymous_reporter import AnonymousReporter
from app.models.incident import Incident
from app.models.incident_update import IncidentUpdate
from app.models.report_quota import ReportQuota
from app.core.security import hash_password
from app.models.user import User
from scripts.bootstrap_admin import provision_admin
from app.services.reporting import reporting_day_and_next_allowed_at


REPORT_PAYLOAD = {
    "title": "Fictional road access issue",
    "description": "A test report for daily quota and moderation checks only.",
    "category": "road",
    "district": "Kaski",
    "municipality": "Pokhara Metropolitan City",
    "ward": 5,
    "locality": "Test locality",
}


def test_daily_quota_window_uses_nepal_calendar_midnight() -> None:
    from datetime import date, datetime, timezone

    local_date, next_allowed = reporting_day_and_next_allowed_at(
        datetime(2026, 12, 14, 18, 30, tzinfo=timezone.utc)
    )
    assert local_date == date(2026, 12, 15)
    assert next_allowed == datetime(2026, 12, 15, 18, 15, tzinfo=timezone.utc)


def test_admin_bootstrap_promotes_only_a_verified_configured_account() -> None:
    user = User(
        email="bootstrap@example.com",
        password_hash="existing-hash",
        display_name="Bootstrap",
        role="user",
        email_verified=True,
    )
    db = Mock()
    db.scalar.side_effect = [user, None]
    assert provision_admin(db, " Bootstrap@example.com ")
    assert user.role == "admin"
    db.commit.assert_called_once()

    already_admin = Mock()
    already_admin.role = "admin"
    repeat_db = Mock()
    repeat_db.scalar.return_value = already_admin
    assert not provision_admin(repeat_db, "bootstrap@example.com")
    repeat_db.commit.assert_not_called()

    unverified = Mock()
    unverified.email_verified = False
    unverified_db = Mock()
    unverified_db.scalar.return_value = unverified
    try:
        provision_admin(unverified_db, "bootstrap@example.com")
    except ValueError as error:
        assert "Verify the configured account" in str(error)
    else:
        raise AssertionError("Unverified account was promoted")
    unverified_db.commit.assert_not_called()


def test_anonymous_daily_limit_is_atomic_for_shared_cookie() -> None:
    first_client = TestClient(app)
    first = first_client.post("/api/v1/incidents", json=REPORT_PAYLOAD)
    assert first.status_code == 201
    assert first.json()["moderation_status"] == "pending"
    cookie_name = "anonymous_reporter"
    token = first_client.cookies.get(cookie_name)
    assert token
    assert "httponly" in first.headers["set-cookie"].lower()

    def submit_once() -> int:
        client = TestClient(app)
        client.cookies.set(cookie_name, token)
        return client.post("/api/v1/incidents", json=REPORT_PAYLOAD).status_code

    with ThreadPoolExecutor(max_workers=2) as executor:
        concurrent_statuses = list(executor.map(lambda _: submit_once(), range(2)))

    assert sorted(concurrent_statuses) == [201, 429]
    incident_id = first.json()["id"]
    with SessionLocal() as db:
        anonymous_reporter_id = db.get(Incident, incident_id).anonymous_reporter_id
        assert anonymous_reporter_id is not None
        quota = db.scalar(
            select(ReportQuota).where(
                ReportQuota.reporter_key == f"anonymous:{anonymous_reporter_id}",
            )
        )
        assert quota is not None
        assert quota.report_count == 2
        created = db.scalars(
            select(Incident).where(
                Incident.anonymous_reporter_id == anonymous_reporter_id,
            )
        ).all()
        created_ids = [incident.id for incident in created]
        db.execute(delete(Incident).where(Incident.id.in_(created_ids)))
        db.execute(delete(ReportQuota).where(ReportQuota.id == quota.id))
        db.commit()


def test_anonymous_reporters_have_independent_daily_limits() -> None:
    first = TestClient(app).post("/api/v1/incidents", json=REPORT_PAYLOAD)
    second = TestClient(app).post("/api/v1/incidents", json=REPORT_PAYLOAD)
    assert first.status_code == 201
    assert second.status_code == 201
    incident_ids = [first.json()["id"], second.json()["id"]]

    with SessionLocal() as db:
        reporter_ids = db.scalars(
            select(Incident.anonymous_reporter_id).where(
                Incident.id.in_(incident_ids),
            )
        ).all()
        db.execute(delete(Incident).where(Incident.id.in_(incident_ids)))
        db.execute(
            delete(ReportQuota).where(
                ReportQuota.reporter_key.in_(
                    [f"anonymous:{reporter_id}" for reporter_id in reporter_ids]
                )
            )
        )
        db.execute(
            delete(AnonymousReporter).where(AnonymousReporter.id.in_(reporter_ids))
        )
        db.commit()


def test_registered_user_daily_limit_is_separate_from_anonymous() -> None:
    email = f"quota-{uuid4()}@example.com"
    password = "A-secure-test-password1"
    with SessionLocal() as db:
        user = User(
            email=email,
            password_hash=hash_password(password),
            display_name="Quota Test",
            role="user",
            email_verified=True,
        )
        db.add(user)
        db.commit()
        user_id = user.id

    client = TestClient(app)
    login = client.post(
        "/api/v1/auth/login",
        json={"email": email, "password": password},
    )
    assert login.status_code == 200
    statuses = [
        client.post("/api/v1/incidents", json=REPORT_PAYLOAD).status_code
        for _ in range(3)
    ]
    assert statuses == [201, 201, 429]

    with SessionLocal() as db:
        db.execute(delete(Incident).where(Incident.reporter_id == user_id))
        db.execute(
            delete(ReportQuota).where(ReportQuota.reporter_key == f"user:{user_id}")
        )
        stored_user = db.get(User, user_id)
        if stored_user is not None:
            db.delete(stored_user)
        db.commit()


def test_admin_moderation_is_protected_and_audited() -> None:
    with SessionLocal() as db:
        admin = User(
            email=f"admin-{uuid4()}@example.com",
            password_hash=hash_password("A-secure-test-password1"),
            display_name="Test Admin",
            role="admin",
            email_verified=True,
        )
        incident = Incident(
            **REPORT_PAYLOAD,
            reporter_id=None,
            lifecycle_status="reported",
            verification_status="community_reported",
            moderation_status="pending",
        )
        db.add_all([admin, incident])
        db.commit()
        admin_id = admin.id
        incident_id = incident.id
        email = admin.email

    anonymous_response = TestClient(app).get("/api/v1/admin/dashboard/stats")
    assert anonymous_response.status_code == 401

    admin_client = TestClient(app)
    login = admin_client.post(
        "/api/v1/auth/login",
        json={"email": email, "password": "A-secure-test-password1"},
    )
    assert login.status_code == 200
    pending = admin_client.get("/api/v1/admin/incidents?status=pending")
    assert pending.status_code == 200
    assert any(item["id"] == str(incident_id) for item in pending.json()["items"])
    public_list = TestClient(app).get("/api/v1/incidents")
    assert public_list.status_code == 200
    assert any(item["id"] == str(incident_id) for item in public_list.json()["items"])
    public_detail = TestClient(app).get(f"/api/v1/incidents/{incident_id}")
    assert public_detail.status_code == 200
    assert public_detail.json()["moderation_status"] == "pending"

    verified = admin_client.patch(
        f"/api/v1/admin/incidents/{incident_id}/status",
        json={"new_status": "verified", "note": "Reviewed test report."},
    )
    assert verified.status_code == 200
    assert verified.json()["moderation_status"] == "verified"
    assert verified.json()["verified_by_id"] == str(admin_id)

    invalid_transition = admin_client.patch(
        f"/api/v1/admin/incidents/{incident_id}/status",
        json={"new_status": "pending"},
    )
    assert invalid_transition.status_code == 409

    resolved = admin_client.patch(
        f"/api/v1/admin/incidents/{incident_id}/status",
        json={"new_status": "resolved", "note": "Resolved in test."},
    )
    assert resolved.status_code == 200
    assert resolved.json()["moderation_status"] == "resolved"
    audit = admin_client.get(
        "/api/v1/admin/audit-logs",
        params={"incident_id": str(incident_id)},
    )
    assert audit.status_code == 200
    assert [entry["new_status"] for entry in audit.json()["items"]] == [
        "resolved",
        "verified",
    ]

    with SessionLocal() as db:
        db.execute(
            delete(AdminAuditLog).where(AdminAuditLog.incident_id == incident_id)
        )
        db.execute(
            delete(IncidentUpdate).where(IncidentUpdate.incident_id == incident_id)
        )
        stored_incident = db.get(Incident, incident_id)
        if stored_incident is not None:
            db.delete(stored_incident)
        stored_admin = db.get(User, admin_id)
        if stored_admin is not None:
            db.delete(stored_admin)
        db.commit()
