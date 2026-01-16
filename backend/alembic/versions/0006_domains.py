"""domains

Revision ID: 0006_domains
Revises: 0005_add_note_file_meta
Create Date: 2026-01-16
"""

from alembic import op
import sqlalchemy as sa


revision = "0006_domains"
down_revision = "0005_add_note_file_meta"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "domains",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("domain", sa.String(255), nullable=False),
        sa.Column("slug", sa.String(64), nullable=False),
        sa.Column("is_system", sa.Boolean, nullable=False, server_default=sa.text("false")),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
    )
    op.create_index("ix_domains_slug", "domains", ["slug"])
    op.create_unique_constraint("uq_domains_slug", "domains", ["slug"])


def downgrade() -> None:
    op.drop_constraint("uq_domains_slug", "domains", type_="unique")
    op.drop_index("ix_domains_slug", table_name="domains")
    op.drop_table("domains")
