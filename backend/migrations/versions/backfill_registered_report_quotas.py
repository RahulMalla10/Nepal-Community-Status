"""backfill daily quotas for existing registered reporters

Revision ID: e2f6147c9a31
Revises: d71c8a4e2f90
Create Date: 2026-12-15 05:30:00 UTC
"""

from typing import Sequence, Union

from alembic import op


revision: str = "e2f6147c9a31"
down_revision: Union[str, Sequence[str], None] = "d71c8a4e2f90"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.execute(
        """
        INSERT INTO report_quotas (
            id, reporter_key, local_date, report_count, created_at, updated_at
        )
        SELECT
            gen_random_uuid(),
            'user:' || reporter_id::text,
            (created_at AT TIME ZONE 'Asia/Kathmandu')::date,
            LEAST(count(*), 2),
            now(),
            now()
        FROM incidents
        WHERE reporter_id IS NOT NULL
        GROUP BY reporter_id, (created_at AT TIME ZONE 'Asia/Kathmandu')::date
        """
    )


def downgrade() -> None:
    pass
