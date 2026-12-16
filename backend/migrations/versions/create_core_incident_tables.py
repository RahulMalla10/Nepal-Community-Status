"""create core incident tables

Revision ID: ef9273ade7c6
Revises:
Create Date: 2026-12-10 11:10:48.728048
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "ef9273ade7c6"
down_revision: Union[str, Sequence[str], None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "users",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("email", sa.String(length=320), nullable=False),
        sa.Column("password_hash", sa.String(length=255), nullable=False),
        sa.Column("display_name", sa.String(length=100), nullable=False),
        sa.Column(
            "role", sa.String(length=20), nullable=False, server_default="reporter"
        ),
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
            "role IN ('reporter', 'moderator', 'admin')", name="ck_users_role"
        ),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("email"),
    )
    op.create_table(
        "incidents",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("title", sa.String(length=200), nullable=False),
        sa.Column("description", sa.Text(), nullable=False),
        sa.Column("category", sa.String(length=50), nullable=False),
        sa.Column("district", sa.String(length=100), nullable=False),
        sa.Column("municipality", sa.String(length=100), nullable=False),
        sa.Column("ward", sa.Integer(), nullable=False),
        sa.Column("locality", sa.String(length=200), nullable=False),
        sa.Column("latitude", sa.Numeric(precision=9, scale=6), nullable=True),
        sa.Column("longitude", sa.Numeric(precision=9, scale=6), nullable=True),
        sa.Column(
            "lifecycle_status",
            sa.String(length=20),
            nullable=False,
            server_default="reported",
        ),
        sa.Column(
            "verification_status",
            sa.String(length=30),
            nullable=False,
            server_default="community_reported",
        ),
        sa.Column("reporter_id", sa.Uuid(), nullable=False),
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
        sa.CheckConstraint("ward BETWEEN 1 AND 33", name="ck_incidents_ward"),
        sa.CheckConstraint(
            "lifecycle_status IN ('reported', 'confirmed', 'being_fixed', 'resolved', 'reopened', 'rejected')",
            name="ck_incidents_lifecycle_status",
        ),
        sa.CheckConstraint(
            "verification_status IN ('community_reported', 'community_confirmed', 'officially_verified')",
            name="ck_incidents_verification_status",
        ),
        sa.ForeignKeyConstraint(["reporter_id"], ["users.id"], ondelete="RESTRICT"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_incidents_category", "incidents", ["category"])
    op.create_index("ix_incidents_district", "incidents", ["district"])
    op.create_index("ix_incidents_lifecycle_status", "incidents", ["lifecycle_status"])
    op.create_index("ix_incidents_municipality", "incidents", ["municipality"])

    op.create_table(
        "incident_confirmations",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("incident_id", sa.Uuid(), nullable=False),
        sa.Column("user_id", sa.Uuid(), nullable=False),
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
        sa.ForeignKeyConstraint(["incident_id"], ["incidents.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint(
            "incident_id", "user_id", name="uq_incident_confirmations_incident_user"
        ),
    )
    op.create_index(
        "ix_incident_confirmations_incident_id",
        "incident_confirmations",
        ["incident_id"],
    )
    op.create_index(
        "ix_incident_confirmations_user_id", "incident_confirmations", ["user_id"]
    )

    op.create_table(
        "incident_updates",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("incident_id", sa.Uuid(), nullable=False),
        sa.Column("user_id", sa.Uuid(), nullable=False),
        sa.Column("previous_status", sa.String(length=20), nullable=False),
        sa.Column("new_status", sa.String(length=20), nullable=False),
        sa.Column("reason", sa.Text(), nullable=False),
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
        sa.ForeignKeyConstraint(["incident_id"], ["incidents.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="RESTRICT"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        "ix_incident_updates_incident_id", "incident_updates", ["incident_id"]
    )
    op.create_index("ix_incident_updates_user_id", "incident_updates", ["user_id"])


def downgrade() -> None:
    op.drop_table("incident_updates")
    op.drop_table("incident_confirmations")
    op.drop_index("ix_incidents_municipality", table_name="incidents")
    op.drop_index("ix_incidents_lifecycle_status", table_name="incidents")
    op.drop_index("ix_incidents_district", table_name="incidents")
    op.drop_index("ix_incidents_category", table_name="incidents")
    op.drop_table("incidents")
    op.drop_table("users")
