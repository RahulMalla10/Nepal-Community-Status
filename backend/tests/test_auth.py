from concurrent.futures import ThreadPoolExecutor
from datetime import date
from threading import Barrier, Lock
from uuid import uuid4

from fastapi.testclient import TestClient
import pytest
from sqlalchemy import delete, select
from sqlalchemy.orm import Session as SQLAlchemySession

from app.core.security import hash_password
from app.core.config import settings
from app.db.session import SessionLocal
from app.main import app
from app.models.anonymous_reporter import AnonymousReporter
from app.models.admin_audit_log import AdminAuditLog
from app.models.email_verification import EmailVerification
from app.models.incident import Incident
from app.models.report_quota import ReportQuota
from app.models.user import User
import app.api.v1.auth as auth_module


client = TestClient(app)


@pytest.fixture(autouse=True)
def reset_rate_limiter():
    auth_module.limiter.reset()
    client.cookies.clear()
    yield
    auth_module.limiter.reset()
    client.cookies.clear()


def test_register_login_me_and_logout(monkeypatch) -> None:
    email = "auth-test@example.com"
    sent_codes: list[str] = []
    monkeypatch.setattr(
        auth_module,
        "send_otp_email",
        lambda recipient, code, purpose: sent_codes.append(code),
    )
    with SessionLocal() as db:
        existing = db.scalar(select(User).where(User.email == email))
        if existing is not None:
            db.delete(existing)
            db.commit()

    register = client.post(
        "/api/v1/auth/register",
        json={
            "email": email,
            "password": "A-secure-test-password1",
            "display_name": "Auth Test",
        },
    )
    assert register.status_code == 201
    assert register.json()["email"] == email
    assert register.json()["email_verified"] is False
    assert register.json()["role"] == "user"

    verify = client.post(
        "/api/v1/auth/verify-email",
        json={"email": email, "code": sent_codes[-1]},
    )
    assert verify.status_code == 200
    assert verify.json()["email_verified"] is True

    duplicate_register = client.post(
        "/api/v1/auth/register",
        json={
            "email": email,
            "password": "A-secure-test-password1",
            "display_name": "Auth Test",
        },
    )
    assert duplicate_register.status_code == 409
    assert "Sign in instead" in duplicate_register.json()["detail"]

    me = client.get("/api/v1/auth/me")
    assert me.status_code == 200
    assert me.json()["display_name"] == "Auth Test"

    admin = client.get("/api/v1/admin/incidents")
    assert admin.status_code == 403

    logout = client.post("/api/v1/auth/logout")
    assert logout.status_code == 204

    login = client.post(
        "/api/v1/auth/login",
        json={
            "email": email,
            "password": "A-secure-test-password1",
        },
    )
    assert login.status_code == 200

    with SessionLocal() as db:
        user = db.scalar(select(User).where(User.email == email))
        if user is not None:
            db.delete(user)
            db.commit()


def test_bearer_token_auth_and_cookie_login() -> None:
    email = f"bearer-auth-{uuid4()}@example.com"
    password = "A-secure-test-password1"
    with SessionLocal() as db:
        user = User(
            email=email,
            password_hash=hash_password(password),
            display_name="Bearer Auth Test",
            role="user",
            email_verified=True,
        )
        db.add(user)
        db.commit()

    try:
        token_response = client.post(
            "/api/v1/auth/token",
            json={"email": email, "password": password},
        )
        assert token_response.status_code == 200
        assert "set-cookie" not in token_response.headers
        token_body = token_response.json()
        assert token_body["token_type"] == "bearer"
        assert token_body["expires_in"] > 0
        assert token_body["user"]["email"] == email

        bearer_me = client.get(
            "/api/v1/auth/me",
            headers={"Authorization": f"Bearer {token_body['access_token']}"},
        )
        assert bearer_me.status_code == 200
        assert bearer_me.json()["email"] == email

        cookie_login = client.post(
            "/api/v1/auth/login",
            json={"email": email, "password": password},
        )
        assert cookie_login.status_code == 200
        assert "access_token=" in cookie_login.headers["set-cookie"]

        invalid_bearer = client.get(
            "/api/v1/auth/me",
            headers={"Authorization": "Bearer invalid"},
        )
        assert invalid_bearer.status_code == 401
    finally:
        with SessionLocal() as db:
            user = db.scalar(select(User).where(User.email == email))
            if user is not None:
                db.delete(user)
                db.commit()


def test_token_email_verification_returns_bearer_without_cookie(monkeypatch) -> None:
    email = f"bearer-verify-{uuid4()}@example.com"
    password = "A-secure-test-password1"
    sent_codes: list[str] = []
    monkeypatch.setattr(
        auth_module,
        "send_otp_email",
        lambda recipient, code, purpose: sent_codes.append(code),
    )

    registration = client.post(
        "/api/v1/auth/register",
        json={
            "email": email,
            "password": password,
            "display_name": "Bearer Verify Test",
        },
    )
    assert registration.status_code == 201

    try:
        verification = client.post(
            "/api/v1/auth/token/verify-email",
            json={"email": email, "code": sent_codes[-1]},
        )
        assert verification.status_code == 200
        assert "set-cookie" not in verification.headers
        token_body = verification.json()
        assert token_body["user"]["email_verified"] is True

        authenticated = client.get(
            "/api/v1/auth/me",
            headers={"Authorization": f"Bearer {token_body['access_token']}"},
        )
        assert authenticated.status_code == 200
    finally:
        with SessionLocal() as db:
            user = db.scalar(select(User).where(User.email == email))
            if user is not None:
                db.delete(user)
                db.commit()


def test_native_anonymous_reporter_token_is_scoped_and_not_cookie_auth(
    tmp_path,
    monkeypatch,
) -> None:
    monkeypatch.setattr(settings, "media_root", str(tmp_path))
    token_response = client.post("/api/v1/auth/anonymous-token")
    assert token_response.status_code == 201
    assert "set-cookie" not in token_response.headers
    reporter_token = token_response.json()["reporter_token"]
    assert reporter_token

    invalid_report = client.post(
        "/api/v1/incidents",
        headers={"X-Anonymous-Reporter-Token": "unknown-token"},
        json={
            "title": "Native report session validation",
            "description": "A test report for native anonymous session validation.",
            "category": "road",
            "district": "Kaski",
            "municipality": "Pokhara Metropolitan City",
            "ward": 5,
            "locality": "Test locality",
        },
    )
    assert invalid_report.status_code == 401
    assert "set-cookie" not in invalid_report.headers

    report = client.post(
        "/api/v1/incidents",
        headers={"X-Anonymous-Reporter-Token": reporter_token},
        json={
            "title": "Native report session validation",
            "description": "A test report for native anonymous session validation.",
            "category": "road",
            "district": "Kaski",
            "municipality": "Pokhara Metropolitan City",
            "ward": 5,
            "locality": "Test locality",
        },
    )
    assert report.status_code == 201
    assert "set-cookie" not in report.headers

    incident_id = report.json()["id"]
    wrong_owner_upload = client.post(
        f"/api/v1/incidents/{incident_id}/media",
        headers={"X-Anonymous-Reporter-Token": "unknown-token"},
        files={"files": ("report.jpg", b"test image bytes", "image/jpeg")},
    )
    assert wrong_owner_upload.status_code == 403

    upload = client.post(
        f"/api/v1/incidents/{incident_id}/media",
        headers={"X-Anonymous-Reporter-Token": reporter_token},
        files={"files": ("report.jpg", b"test image bytes", "image/jpeg")},
    )
    assert upload.status_code == 201
    assert len(upload.json()["files"]) == 1

    with SessionLocal() as db:
        incident = db.get(Incident, incident_id)
        assert incident is not None
        reporter_id = incident.anonymous_reporter_id
        assert reporter_id is not None
        reporter = db.get(AnonymousReporter, reporter_id)
        assert reporter is not None
        assert reporter.token_hash != reporter_token
        db.delete(incident)
        db.execute(
            delete(ReportQuota).where(
                ReportQuota.reporter_key == f"anonymous:{reporter_id}",
            )
        )
        db.delete(reporter)
        db.commit()


def test_register_rolls_back_when_verification_email_fails(monkeypatch) -> None:
    email = "auth-email-failure-test@example.com"

    def fail_to_send(*args) -> None:
        raise RuntimeError("SMTP unavailable")

    monkeypatch.setattr(auth_module, "send_otp_email", fail_to_send)

    failed_register = client.post(
        "/api/v1/auth/register",
        json={
            "email": email,
            "password": "A-secure-test-password1",
            "display_name": "Auth Email Failure Test",
        },
    )

    assert failed_register.status_code == 502
    assert "Please try again" in failed_register.json()["detail"]
    with SessionLocal() as db:
        assert db.scalar(select(User).where(User.email == email)) is None

    monkeypatch.setattr(auth_module, "send_otp_email", lambda *args: None)
    retry_register = client.post(
        "/api/v1/auth/register",
        json={
            "email": email,
            "password": "A-secure-test-password1",
            "display_name": "Auth Email Failure Test",
        },
    )
    assert retry_register.status_code == 201

    with SessionLocal() as db:
        user = db.scalar(select(User).where(User.email == email))
        assert user is not None
        user_id = user.id
        db.delete(user)
        db.commit()
        assert (
            db.scalar(
                select(EmailVerification).where(EmailVerification.user_id == user_id)
            )
            is None
        )


def test_duplicate_unverified_registration_is_idempotent(monkeypatch) -> None:
    email = "auth-duplicate-pending-test@example.com"
    sent_codes: list[str] = []
    monkeypatch.setattr(
        auth_module,
        "send_otp_email",
        lambda recipient, code, purpose: sent_codes.append(code),
    )

    first_register = client.post(
        "/api/v1/auth/register",
        json={
            "email": email,
            "password": "A-secure-test-password1",
            "display_name": "Auth Duplicate Test",
        },
    )
    assert first_register.status_code == 201

    duplicate_register = client.post(
        "/api/v1/auth/register",
        json={
            "email": email,
            "password": "A-secure-test-password1",
            "display_name": "Auth Duplicate Test",
        },
    )

    assert duplicate_register.status_code == 201
    assert duplicate_register.json()["id"] == first_register.json()["id"]
    assert len(sent_codes) == 1

    wrong_password_register = client.post(
        "/api/v1/auth/register",
        json={
            "email": email,
            "password": "Another-secure-test-password1",
            "display_name": "Auth Duplicate Test",
        },
    )
    assert wrong_password_register.status_code == 409

    with SessionLocal() as db:
        user = db.scalar(select(User).where(User.email == email))
        assert user is not None
        db.delete(user)
        db.commit()


def test_concurrent_duplicate_registration_returns_existing_account(
    monkeypatch,
) -> None:
    email = "auth-concurrent-register-test@example.com"
    password = "A-secure-test-password1"
    sent_codes: list[str] = []
    monkeypatch.setattr(
        auth_module,
        "send_otp_email",
        lambda recipient, code, purpose: sent_codes.append(code),
    )

    with SessionLocal() as db:
        existing = db.scalar(select(User).where(User.email == email))
        if existing is not None:
            db.delete(existing)
            db.commit()

    barrier = Barrier(2)
    lock = Lock()
    empty_user_selects = 0
    original_scalar = SQLAlchemySession.scalar

    def wait_for_both_registration_checks(
        session,
        statement,
        *args,
        **kwargs,
    ):
        nonlocal empty_user_selects
        result = original_scalar(session, statement, *args, **kwargs)
        is_user_select = bool(
            getattr(statement, "column_descriptions", ())
            and statement.column_descriptions[0].get("entity") is User
        )
        if result is None and is_user_select:
            with lock:
                should_wait = empty_user_selects < 2
                empty_user_selects += 1
            if should_wait:
                barrier.wait(timeout=5)
        return result

    monkeypatch.setattr(
        SQLAlchemySession,
        "scalar",
        wait_for_both_registration_checks,
    )

    def register() -> tuple[int, dict[str, object]]:
        with TestClient(app) as concurrent_client:
            response = concurrent_client.post(
                "/api/v1/auth/register",
                json={
                    "email": email,
                    "password": password,
                    "display_name": "Concurrent Auth Test",
                },
            )
        return response.status_code, response.json()

    try:
        with ThreadPoolExecutor(max_workers=2) as executor:
            responses = list(executor.map(lambda _: register(), range(2)))

        assert [response[0] for response in responses] == [201, 201]
        assert responses[0][1]["id"] == responses[1][1]["id"]
        assert len(sent_codes) == 1
    finally:
        with SessionLocal() as db:
            user = db.scalar(select(User).where(User.email == email))
            if user is not None:
                db.delete(user)
                db.commit()


def test_delete_account_requires_password(monkeypatch) -> None:
    email = "delete-auth-test@example.com"
    sent_codes: list[str] = []
    monkeypatch.setattr(
        auth_module,
        "send_otp_email",
        lambda recipient, code, purpose: sent_codes.append(code),
    )
    with SessionLocal() as db:
        existing = db.scalar(select(User).where(User.email == email))
        if existing is not None:
            db.delete(existing)
            db.commit()

    register = client.post(
        "/api/v1/auth/register",
        json={
            "email": email,
            "password": "A-secure-test-password1",
            "display_name": "Delete Test",
        },
    )
    assert register.status_code == 201

    verify = client.post(
        "/api/v1/auth/verify-email",
        json={"email": email, "code": sent_codes[-1]},
    )
    assert verify.status_code == 200

    wrong_password = client.request(
        "DELETE",
        "/api/v1/auth/me",
        json={"password": "Wrong-password"},
    )
    assert wrong_password.status_code == 401

    deleted = client.request(
        "DELETE",
        "/api/v1/auth/me",
        json={"password": "A-secure-test-password1"},
    )
    assert deleted.status_code == 204

    with SessionLocal() as db:
        user = db.scalar(select(User).where(User.email == email))
        if user is not None:
            db.delete(user)
            db.commit()


def test_delete_account_cors_preflight_allows_delete() -> None:
    response = TestClient(app).options(
        "/api/v1/auth/me",
        headers={
            "Origin": "http://127.0.0.1:5173",
            "Access-Control-Request-Method": "DELETE",
            "Access-Control-Request-Headers": "content-type",
        },
    )

    assert response.status_code == 200
    assert response.headers["access-control-allow-origin"] == (
        "http://127.0.0.1:5173"
    )
    assert "DELETE" in response.headers["access-control-allow-methods"]


def test_delete_admin_preserves_anonymized_moderation_history() -> None:
    email = f"delete-admin-{uuid4()}@example.com"
    password = "A-secure-test-password1"
    with SessionLocal() as db:
        admin = User(
            email=email,
            password_hash=hash_password(password),
            display_name="Delete Admin Test",
            role="admin",
            email_verified=True,
        )
        db.add(admin)
        db.flush()
        incident = Incident(
            title="Admin deletion test report",
            description="Fictional report used to test admin account deletion.",
            category="road",
            district="Test District",
            municipality="Test Municipality",
            ward=5,
            locality="Test Locality",
            lifecycle_status="resolved",
            verification_status="community_reported",
            moderation_status="resolved",
            reporter_id=admin.id,
            verified_by_id=admin.id,
            resolved_by_id=admin.id,
        )
        db.add(incident)
        db.flush()
        audit_log = AdminAuditLog(
            admin_user_id=admin.id,
            incident_id=incident.id,
            action="status_changed",
            previous_status="verified",
            new_status="resolved",
            note="Private test audit note.",
        )
        quota = ReportQuota(
            reporter_key=f"user:{admin.id}",
            local_date=date.today(),
            report_count=1,
        )
        db.add_all([audit_log, quota])
        db.commit()
        admin_id = admin.id
        incident_id = incident.id
        audit_log_id = audit_log.id

    try:
        login = client.post(
            "/api/v1/auth/login",
            json={"email": email, "password": password},
        )
        assert login.status_code == 200
        deleted = client.request(
            "DELETE",
            "/api/v1/auth/me",
            json={"password": password},
        )
        assert deleted.status_code == 204

        with SessionLocal() as db:
            assert db.get(User, admin_id) is None
            incident = db.get(Incident, incident_id)
            assert incident is not None
            assert incident.reporter_id is None
            assert incident.verified_by_id is None
            assert incident.resolved_by_id is None
            audit_log = db.get(AdminAuditLog, audit_log_id)
            assert audit_log is not None
            assert audit_log.admin_user_id is None
            assert (
                db.scalar(
                    select(ReportQuota).where(
                        ReportQuota.reporter_key == f"user:{admin_id}"
                    )
                )
                is None
            )
    finally:
        with SessionLocal() as db:
            audit_log = db.get(AdminAuditLog, audit_log_id)
            if audit_log is not None:
                db.delete(audit_log)
            incident = db.get(Incident, incident_id)
            if incident is not None:
                incident.reporter_id = None
                incident.verified_by_id = None
                incident.resolved_by_id = None
                db.delete(incident)
            quota = db.scalar(
                select(ReportQuota).where(
                    ReportQuota.reporter_key == f"user:{admin_id}"
                )
            )
            if quota is not None:
                db.delete(quota)
            admin = db.get(User, admin_id)
            if admin is not None:
                db.delete(admin)
            db.commit()


def test_confirmation_requires_authentication() -> None:
    with SessionLocal() as db:
        incident = Incident(
            title="Auth test incident",
            description="Fictional incident used only for authentication testing.",
            category="water",
            district="Test District",
            municipality="Test Municipality",
            ward=5,
            locality="Test Locality",
            lifecycle_status="reported",
            verification_status="community_reported",
            reporter_id=None,
        )
        db.add(incident)
        db.commit()
        db.refresh(incident)
        incident_id = incident.id

    try:
        response = TestClient(app).post(f"/api/v1/incidents/{incident_id}/confirm")
        assert response.status_code == 401
    finally:
        with SessionLocal() as db:
            stored = db.get(Incident, incident_id)
            if stored is not None:
                db.delete(stored)
                db.commit()
