from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from sqlalchemy import delete, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.dependencies import get_current_user
from app.core.security import (
    create_access_token,
    hash_password,
    verify_password,
)
from app.core.config import settings
from app.db.dependencies import get_db
from app.models.user import User
from app.schemas.auth import (
    AccessTokenResponse,
    AnonymousReporterTokenResponse,
    LoginRequest,
    RegisterRequest,
    UserResponse,
)
from app.models.incident import Incident
from app.schemas.incident import IncidentResponse
from app.models.email_verification import EmailVerification
from app.models.confirmation import Confirmation
from app.models.incident_update import IncidentUpdate
from app.models.admin_audit_log import AdminAuditLog
from app.models.report_quota import ReportQuota
from app.schemas.auth import DeleteAccountRequest, VerifyEmailRequest
from app.core.email import send_otp_email
from app.core.limiter import limiter
from app.services.reporting import resolve_anonymous_reporter
from datetime import datetime, timedelta, timezone
from hashlib import sha256
from secrets import randbelow


router = APIRouter(prefix="/auth", tags=["authentication"])


@router.post(
    "/anonymous-token",
    response_model=AnonymousReporterTokenResponse,
    status_code=status.HTTP_201_CREATED,
)
@limiter.limit("20/hour")
def issue_anonymous_reporter_token(
    request: Request,
    db: Session = Depends(get_db),
) -> AnonymousReporterTokenResponse:
    _, reporter_token = resolve_anonymous_reporter(db, None)
    if reporter_token is None:
        raise RuntimeError("Unable to create anonymous reporter identity")
    db.commit()
    return AnonymousReporterTokenResponse(reporter_token=reporter_token)


def set_session_cookie(response: Response, user: User) -> None:
    response.set_cookie(
        key="access_token",
        value=create_access_token(user.id),
        httponly=True,
        secure=settings.environment == "production",
        samesite="lax",
        max_age=settings.access_token_minutes * 60,
        path="/",
    )


def continue_existing_registration(user: User, password: str) -> User:
    if not user.email_verified and verify_password(password, user.password_hash):
        return user

    detail = (
        "This email already has an account. Sign in instead."
        if user.email_verified
        else "An unverified account already exists. Use its original password "
        "to continue verification."
    )
    raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=detail)


def authenticate_user(db: Session, payload: LoginRequest) -> User:
    email = str(payload.email).lower()
    user = db.scalar(select(User).where(User.email == email))
    if user is None or not verify_password(payload.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password",
        )
    if not user.email_verified:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Email verification required",
        )
    return user


def access_token_response(user: User) -> AccessTokenResponse:
    return AccessTokenResponse(
        access_token=create_access_token(user.id),
        expires_in=settings.access_token_minutes * 60,
        user=user,
    )


def verify_email_code(payload: VerifyEmailRequest, db: Session) -> User:
    email = str(payload.email).lower()
    user = db.scalar(select(User).where(User.email == email))
    if user is None:
        raise HTTPException(status_code=404, detail="Account not found")

    code_hash = sha256(payload.code.encode()).hexdigest()
    verification = db.scalar(
        select(EmailVerification)
        .where(
            EmailVerification.user_id == user.id,
            EmailVerification.code_hash == code_hash,
            EmailVerification.purpose == "email_verification",
            EmailVerification.consumed_at.is_(None),
        )
        .order_by(EmailVerification.created_at.desc())
    )
    if verification is None:
        raise HTTPException(status_code=400, detail="Invalid verification code")
    if verification.expires_at <= datetime.now(timezone.utc):
        raise HTTPException(status_code=400, detail="Verification code has expired")

    verification.consumed_at = datetime.now(timezone.utc)
    user.email_verified = True
    db.commit()
    db.refresh(user)
    return user


@router.post(
    "/register", response_model=UserResponse, status_code=status.HTTP_201_CREATED
)
@limiter.limit("5/minute")
def register(
    request: Request,
    payload: RegisterRequest,
    response: Response,
    db: Session = Depends(get_db),
) -> User:
    email = str(payload.email).lower()
    existing = db.scalar(select(User).where(User.email == email))
    if existing is not None:
        return continue_existing_registration(existing, payload.password)

    user = User(
        email=email,
        password_hash=hash_password(payload.password),
        display_name=payload.display_name,
        role="user",
        email_verified=False,
    )
    db.add(user)
    try:
        db.flush()
    except IntegrityError as error:
        db.rollback()
        constraint_name = getattr(
            getattr(error.orig, "diag", None),
            "constraint_name",
            None,
        )
        if (
            getattr(error.orig, "sqlstate", None) != "23505"
            or constraint_name != "users_email_key"
        ):
            raise

        existing = db.scalar(select(User).where(User.email == email))
        if existing is None:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Registration is already being completed. Please retry.",
            ) from error
        return continue_existing_registration(existing, payload.password)
    code = f"{randbelow(1_000_000):06d}"
    verification = EmailVerification(
        user_id=user.id,
        code_hash=sha256(code.encode()).hexdigest(),
        expires_at=datetime.now(timezone.utc) + timedelta(hours=24),
        purpose="email_verification",
    )
    db.add(verification)
    try:
        send_otp_email(email, code, "email")
    except Exception as error:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=(
                "Registration failed because the verification email could not "
                "be sent. Please try again."
            ),
        ) from error
    db.commit()
    db.refresh(user)
    return user


@router.post("/login", response_model=UserResponse)
@limiter.limit("10/minute")
def login(
    request: Request,
    payload: LoginRequest,
    response: Response,
    db: Session = Depends(get_db),
) -> User:
    user = authenticate_user(db, payload)
    set_session_cookie(response, user)
    return user


@router.post("/token", response_model=AccessTokenResponse)
@limiter.limit("10/minute")
def issue_access_token(
    request: Request,
    payload: LoginRequest,
    db: Session = Depends(get_db),
) -> AccessTokenResponse:
    return access_token_response(authenticate_user(db, payload))


@router.post(
    "/token/verify-email",
    response_model=AccessTokenResponse,
)
@limiter.limit("5/minute")
def verify_email_for_token(
    request: Request,
    payload: VerifyEmailRequest,
    db: Session = Depends(get_db),
) -> AccessTokenResponse:
    return access_token_response(verify_email_code(payload, db))


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
def logout(response: Response) -> Response:
    logout_response = Response(status_code=status.HTTP_204_NO_CONTENT)
    logout_response.delete_cookie("access_token", path="/")
    return logout_response


@router.get("/me", response_model=UserResponse)
def me(user: User = Depends(get_current_user)) -> User:
    return user


@router.get("/me/incidents", response_model=list[IncidentResponse])
def my_incidents(
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[Incident]:
    from sqlalchemy import select

    incidents = db.scalars(
        select(Incident)
        .where(Incident.reporter_id == user.id)
        .order_by(Incident.updated_at.desc())
    ).all()
    return list(incidents)


@router.post("/verify-email", response_model=UserResponse)
def verify_email(
    payload: VerifyEmailRequest,
    response: Response,
    db: Session = Depends(get_db),
) -> User:
    user = verify_email_code(payload, db)
    set_session_cookie(response, user)
    return user


@router.post("/resend-verification")
@limiter.limit("3/hour")
def resend_verification(
    request: Request,
    payload: LoginRequest,
    db: Session = Depends(get_db),
) -> dict[str, str]:
    email = str(payload.email).lower()
    user = db.scalar(select(User).where(User.email == email))
    if user is None or not verify_password(payload.password, user.password_hash):
        raise HTTPException(status_code=401, detail="Invalid email or password")
    if user.email_verified:
        return {"status": "already_verified"}

    code = f"{randbelow(1_000_000):06d}"
    verification = EmailVerification(
        user_id=user.id,
        code_hash=sha256(code.encode()).hexdigest(),
        expires_at=datetime.now(timezone.utc) + timedelta(hours=24),
        purpose="email_verification",
    )
    db.add(verification)
    db.commit()
    try:
        send_otp_email(email, code, "email")
    except Exception as error:
        raise HTTPException(
            status_code=502,
            detail="Verification email could not be sent",
        ) from error
    return {"status": "sent"}


@router.delete("/me", status_code=status.HTTP_204_NO_CONTENT)
def delete_account(
    payload: DeleteAccountRequest,
    response: Response,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Response:
    if not verify_password(payload.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Password confirmation required",
        )

    db.execute(
        update(Incident).where(Incident.reporter_id == user.id).values(reporter_id=None)
    )
    db.execute(
        update(Incident)
        .where(Incident.verified_by_id == user.id)
        .values(verified_by_id=None)
    )
    db.execute(
        update(Incident)
        .where(Incident.resolved_by_id == user.id)
        .values(resolved_by_id=None)
    )
    db.execute(
        update(AdminAuditLog)
        .where(AdminAuditLog.admin_user_id == user.id)
        .values(admin_user_id=None)
    )
    db.execute(
        delete(ReportQuota).where(ReportQuota.reporter_key == f"user:{user.id}")
    )
    db.execute(delete(EmailVerification).where(EmailVerification.user_id == user.id))
    db.execute(delete(IncidentUpdate).where(IncidentUpdate.user_id == user.id))
    db.execute(delete(Confirmation).where(Confirmation.user_id == user.id))
    db.delete(user)
    try:
        db.commit()
    except IntegrityError as error:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=(
                "This account is referenced by moderation history and cannot be "
                "deleted. Ask another administrator to review account removal."
            ),
        ) from error

    logout_response = Response(status_code=status.HTTP_204_NO_CONTENT)
    logout_response.delete_cookie("access_token", path="/")
    return logout_response
