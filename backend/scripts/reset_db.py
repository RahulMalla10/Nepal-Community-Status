import argparse
import os
from pathlib import Path
from shutil import rmtree

from sqlalchemy import create_engine, text
from dotenv import load_dotenv


TABLES = (
    "email_verifications",
    "incident_media",
    "incident_confirmations",
    "incident_updates",
    "admin_audit_logs",
    "report_quotas",
    "incidents",
    "anonymous_reporters",
    "users",
)


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Delete all application records from the configured database."
    )
    parser.add_argument(
        "--confirm",
        action="store_true",
        help="Confirm that all application records and optionally media files will be deleted.",
    )
    parser.add_argument(
        "--keep-media",
        action="store_true",
        help="Keep uploaded media files while clearing database records.",
    )
    return parser.parse_args()


def main() -> None:
    args = parse_args()
    if not args.confirm:
        raise SystemExit(
            "Refusing to reset the database. Pass --confirm only after backing up "
            "all required data."
        )

    load_dotenv()
    database_url = os.getenv(
        "DATABASE_URL",
        "postgresql+psycopg://rahul@/nepal_community_status",
    )
    engine = create_engine(database_url)

    with engine.begin() as connection:
        table_names = ", ".join(f'"{table}"' for table in TABLES)
        connection.execute(
            text(f"TRUNCATE TABLE {table_names} RESTART IDENTITY CASCADE")
        )

    if not args.keep_media:
        media_root = Path(os.getenv("MEDIA_ROOT", "./media")).resolve()
        if media_root.exists():
            rmtree(media_root)
            media_root.mkdir(parents=True, exist_ok=True)

    print("Application database records and optional media files have been reset.")


if __name__ == "__main__":
    main()
