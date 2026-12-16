import os
import sys
from pathlib import Path

from dotenv import load_dotenv
from sqlalchemy import select
from sqlalchemy.orm import Session

# Direct script execution adds scripts/, not backend/, to Python's import path.
backend_root = str(Path(__file__).resolve().parents[1])
if backend_root not in sys.path:
    sys.path.insert(0, backend_root)

from app.db.session import SessionLocal  # noqa: E402
from app.models.user import User  # noqa: E402


def provision_admin(db: Session, configured_email: str) -> bool:
    email = configured_email.strip().lower()
    if not email:
        raise ValueError("Set INITIAL_ADMIN_EMAIL before provisioning an admin.")

    user = db.scalar(select(User).where(User.email == email))
    if user is None:
        raise ValueError(
            "Register with INITIAL_ADMIN_EMAIL, verify that email, then rerun "
            "this command."
        )
    if not user.email_verified:
        raise ValueError(
            "Verify the configured account through the existing email OTP flow "
            "before provisioning it."
        )
    if user.role == "admin":
        return False

    other_admin = db.scalar(
        select(User).where(User.role == "admin", User.id != user.id).limit(1)
    )
    if other_admin is not None:
        raise ValueError(
            "An administrator already exists; refusing initial-admin bootstrap."
        )

    user.role = "admin"
    db.commit()
    return True


def main() -> None:
    load_dotenv()
    configured_email = os.getenv("INITIAL_ADMIN_EMAIL", "").strip().lower()
    try:
        with SessionLocal() as db:
            changed = provision_admin(db, configured_email)
    except ValueError as error:
        raise SystemExit(str(error)) from error
    print(
        "Administrator role provisioned."
        if changed
        else "Configured account is already an administrator."
    )


if __name__ == "__main__":
    main()
