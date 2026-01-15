"""add note file meta

Revision ID: 0005_add_note_file_meta
Revises: 0004_subscriptions
Create Date: 2026-01-15 00:00:00.000000
"""

from alembic import op
import sqlalchemy as sa


revision = "0005_add_note_file_meta"
down_revision = "0004_subscriptions"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("notes", sa.Column("file_name", sa.Text(), nullable=True))
    op.add_column("notes", sa.Column("mime", sa.Text(), nullable=True))


def downgrade() -> None:
    op.drop_column("notes", "mime")
    op.drop_column("notes", "file_name")
