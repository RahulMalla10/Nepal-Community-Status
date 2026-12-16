"""allow ward number 33

Revision ID: c1d9e7a4b5f6
Revises: 66a9fd372c98
Create Date: 2026-12-11 05:47:44 UTC
"""

from typing import Sequence, Union

from alembic import op


revision: str = "c1d9e7a4b5f6"
down_revision: Union[str, Sequence[str], None] = "66a9fd372c98"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.drop_constraint("ck_incidents_ward", "incidents", type_="check")
    op.create_check_constraint(
        "ck_incidents_ward",
        "incidents",
        "ward BETWEEN 1 AND 33",
    )


def downgrade() -> None:
    op.drop_constraint("ck_incidents_ward", "incidents", type_="check")
    op.create_check_constraint(
        "ck_incidents_ward",
        "incidents",
        "ward BETWEEN 1 AND 32",
    )
