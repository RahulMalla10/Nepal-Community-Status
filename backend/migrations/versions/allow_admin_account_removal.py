"""preserve moderation history after admin account removal

Revision ID: f3a5c9b17d20
Revises: e2f6147c9a31
Create Date: 2026-12-15 05:38:00 UTC
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "f3a5c9b17d20"
down_revision: Union[str, Sequence[str], None] = "e2f6147c9a31"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.drop_constraint(
        "admin_audit_logs_admin_user_id_fkey",
        "admin_audit_logs",
        type_="foreignkey",
    )
    op.alter_column(
        "admin_audit_logs",
        "admin_user_id",
        existing_type=sa.Uuid(),
        nullable=True,
    )
    op.create_foreign_key(
        "fk_admin_audit_logs_admin_user_id_users",
        "admin_audit_logs",
        "users",
        ["admin_user_id"],
        ["id"],
        ondelete="SET NULL",
    )

    for constraint_name, column_name in (
        ("fk_incidents_verified_by_id_users", "verified_by_id"),
        ("fk_incidents_resolved_by_id_users", "resolved_by_id"),
    ):
        op.drop_constraint(
            constraint_name,
            "incidents",
            type_="foreignkey",
        )
        op.create_foreign_key(
            constraint_name,
            "incidents",
            "users",
            [column_name],
            ["id"],
            ondelete="SET NULL",
        )


def downgrade() -> None:
    connection = op.get_bind()
    anonymous_audit_entries = connection.execute(
        sa.text(
            "SELECT count(*) FROM admin_audit_logs WHERE admin_user_id IS NULL"
        )
    ).scalar_one()
    if anonymous_audit_entries:
        raise RuntimeError(
            "Cannot downgrade: deleted admin identities are retained as null "
            "audit actors. Restore a backup before downgrading."
        )

    for constraint_name, column_name in (
        ("fk_incidents_verified_by_id_users", "verified_by_id"),
        ("fk_incidents_resolved_by_id_users", "resolved_by_id"),
    ):
        op.drop_constraint(
            constraint_name,
            "incidents",
            type_="foreignkey",
        )
        op.create_foreign_key(
            constraint_name,
            "incidents",
            "users",
            [column_name],
            ["id"],
            ondelete="RESTRICT",
        )

    op.drop_constraint(
        "fk_admin_audit_logs_admin_user_id_users",
        "admin_audit_logs",
        type_="foreignkey",
    )
    op.alter_column(
        "admin_audit_logs",
        "admin_user_id",
        existing_type=sa.Uuid(),
        nullable=False,
    )
    op.create_foreign_key(
        "admin_audit_logs_admin_user_id_fkey",
        "admin_audit_logs",
        "users",
        ["admin_user_id"],
        ["id"],
        ondelete="RESTRICT",
    )
