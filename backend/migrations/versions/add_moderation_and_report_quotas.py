"""add incident moderation, audit, and reporter quotas

Revision ID: d71c8a4e2f90
Revises: c1d9e7a4b5f6
Create Date: 2026-12-15 05:00:00 UTC
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "d71c8a4e2f90"
down_revision: Union[str, Sequence[str], None] = "c1d9e7a4b5f6"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "anonymous_reporters",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("token_hash", sa.String(length=64), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("token_hash", name="uq_anonymous_reporters_token_hash"),
    )
    op.create_table(
        "report_quotas",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("reporter_key", sa.String(length=80), nullable=False),
        sa.Column("local_date", sa.Date(), nullable=False),
        sa.Column("report_count", sa.Integer(), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.CheckConstraint(
            "report_count BETWEEN 1 AND 2",
            name="ck_report_quota_count",
        ),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint(
            "reporter_key",
            "local_date",
            name="uq_report_quotas_reporter_date",
        ),
    )
    op.create_table(
        "admin_audit_logs",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("admin_user_id", sa.Uuid(), nullable=False),
        sa.Column("incident_id", sa.Uuid(), nullable=False),
        sa.Column("action", sa.String(length=30), nullable=False),
        sa.Column("previous_status", sa.String(length=20), nullable=False),
        sa.Column("new_status", sa.String(length=20), nullable=False),
        sa.Column("note", sa.Text(), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(
            ["admin_user_id"],
            ["users.id"],
            ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["incident_id"],
            ["incidents.id"],
            ondelete="RESTRICT",
        ),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        "ix_admin_audit_logs_admin_user_id",
        "admin_audit_logs",
        ["admin_user_id"],
    )
    op.create_index(
        "ix_admin_audit_logs_incident_id",
        "admin_audit_logs",
        ["incident_id"],
    )

    op.drop_constraint("ck_users_role", "users", type_="check")
    op.execute("UPDATE users SET role = 'user' WHERE role = 'reporter'")
    op.execute("UPDATE users SET role = 'admin' WHERE role = 'moderator'")
    op.create_check_constraint(
        "ck_users_role",
        "users",
        "role IN ('user', 'admin')",
    )
    op.alter_column(
        "users",
        "role",
        existing_type=sa.String(length=20),
        server_default="user",
    )

    op.add_column(
        "incidents",
        sa.Column("moderation_status", sa.String(length=20), nullable=True),
    )
    op.add_column(
        "incidents",
        sa.Column("verified_by_id", sa.Uuid(), nullable=True),
    )
    op.add_column(
        "incidents",
        sa.Column("verified_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.add_column(
        "incidents",
        sa.Column("resolved_by_id", sa.Uuid(), nullable=True),
    )
    op.add_column(
        "incidents",
        sa.Column("resolved_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.add_column(
        "incidents",
        sa.Column("anonymous_reporter_id", sa.Uuid(), nullable=True),
    )
    op.execute(
        """
        UPDATE incidents
        SET moderation_status = CASE lifecycle_status
            WHEN 'confirmed' THEN 'verified'
            WHEN 'being_fixed' THEN 'verified'
            WHEN 'resolved' THEN 'resolved'
            ELSE 'pending'
        END
        """
    )
    op.alter_column(
        "incidents",
        "moderation_status",
        existing_type=sa.String(length=20),
        nullable=False,
        server_default="pending",
    )
    op.create_check_constraint(
        "ck_incidents_moderation_status",
        "incidents",
        "moderation_status IN ('pending', 'verified', 'resolved')",
    )
    op.create_index(
        "ix_incidents_moderation_status",
        "incidents",
        ["moderation_status"],
    )
    op.create_foreign_key(
        "fk_incidents_verified_by_id_users",
        "incidents",
        "users",
        ["verified_by_id"],
        ["id"],
        ondelete="RESTRICT",
    )
    op.create_foreign_key(
        "fk_incidents_resolved_by_id_users",
        "incidents",
        "users",
        ["resolved_by_id"],
        ["id"],
        ondelete="RESTRICT",
    )
    op.create_foreign_key(
        "fk_incidents_anonymous_reporter_id_anonymous_reporters",
        "incidents",
        "anonymous_reporters",
        ["anonymous_reporter_id"],
        ["id"],
        ondelete="RESTRICT",
    )


def downgrade() -> None:
    op.drop_constraint(
        "fk_incidents_anonymous_reporter_id_anonymous_reporters",
        "incidents",
        type_="foreignkey",
    )
    op.drop_constraint(
        "fk_incidents_resolved_by_id_users",
        "incidents",
        type_="foreignkey",
    )
    op.drop_constraint(
        "fk_incidents_verified_by_id_users",
        "incidents",
        type_="foreignkey",
    )
    op.drop_index("ix_incidents_moderation_status", table_name="incidents")
    op.drop_constraint(
        "ck_incidents_moderation_status",
        "incidents",
        type_="check",
    )
    op.drop_column("incidents", "anonymous_reporter_id")
    op.drop_column("incidents", "resolved_at")
    op.drop_column("incidents", "resolved_by_id")
    op.drop_column("incidents", "verified_at")
    op.drop_column("incidents", "verified_by_id")
    op.drop_column("incidents", "moderation_status")

    op.drop_constraint("ck_users_role", "users", type_="check")
    op.execute("UPDATE users SET role = 'reporter' WHERE role = 'user'")
    op.create_check_constraint(
        "ck_users_role",
        "users",
        "role IN ('reporter', 'moderator', 'admin')",
    )
    op.alter_column(
        "users",
        "role",
        existing_type=sa.String(length=20),
        server_default="reporter",
    )

    op.drop_index("ix_admin_audit_logs_incident_id", table_name="admin_audit_logs")
    op.drop_index("ix_admin_audit_logs_admin_user_id", table_name="admin_audit_logs")
    op.drop_table("admin_audit_logs")
    op.drop_table("report_quotas")
    op.drop_table("anonymous_reporters")
