"""domains

Revision ID: 0006_domains
Revises: 0005_add_note_file_meta
Create Date: 2026-01-16
"""

from alembic import op
import sqlalchemy as sa
from sqlalchemy import inspect


revision = "0006_domains"
down_revision = "0005_add_note_file_meta"
branch_labels = None
depends_on = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = inspect(bind)
    table_names = set(inspector.get_table_names())
    if "domains" not in table_names:
        op.create_table(
            "domains",
            sa.Column("id", sa.Integer, primary_key=True),
            sa.Column("domain", sa.String(255), nullable=False),
            sa.Column("slug", sa.String(64), nullable=False),
            sa.Column("is_system", sa.Boolean, nullable=False, server_default=sa.text("false")),
            sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("CURRENT_TIMESTAMP"), nullable=False),
            sa.UniqueConstraint("slug", name="uq_domains_slug"),
        )
        op.create_index("ix_domains_slug", "domains", ["slug"])
        return

    existing_indexes = {idx.get("name") for idx in inspector.get_indexes("domains")}
    existing_uniques = {uc.get("name") for uc in inspector.get_unique_constraints("domains")}
    if "ix_domains_slug" not in existing_indexes:
        op.create_index("ix_domains_slug", "domains", ["slug"])
    if "uq_domains_slug" not in existing_indexes and "uq_domains_slug" not in existing_uniques:
        op.create_index("uq_domains_slug", "domains", ["slug"], unique=True)


def downgrade() -> None:
    bind = op.get_bind()
    inspector = inspect(bind)
    if "domains" not in inspector.get_table_names():
        return
    existing_indexes = {idx.get("name") for idx in inspector.get_indexes("domains")}
    if "uq_domains_slug" in existing_indexes:
        op.drop_index("uq_domains_slug", table_name="domains")
    if "ix_domains_slug" in existing_indexes:
        op.drop_index("ix_domains_slug", table_name="domains")
    op.drop_table("domains")
