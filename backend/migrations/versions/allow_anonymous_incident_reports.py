"""allow anonymous incident reports

Revision ID: b709f4c5f308
Revises: ef9273ade7c6
Create Date: 2026-12-10 11:15:18.266380
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "b709f4c5f308"
down_revision: Union[str, Sequence[str], None] = "ef9273ade7c6"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.alter_column("incidents", "reporter_id", existing_type=sa.Uuid(), nullable=True)


def downgrade() -> None:
    op.alter_column("incidents", "reporter_id", existing_type=sa.Uuid(), nullable=False)
