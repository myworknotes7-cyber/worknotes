"""add indexes for notes domain and tags

Revision ID: 0009_add_notes_tags_indexes
Revises: 0008_docs_autosort_and_telegram
Create Date: 2026-01-28
"""

from alembic import op
from sqlalchemy import inspect


revision = "0009_add_notes_tags_indexes"
down_revision = "0008_docs_autosort_and_telegram"
branch_labels = None
depends_on = None


def _has_index(inspector, table: str, name: str) -> bool:
    try:
        indexes = inspector.get_indexes(table)
    except Exception:
        return False
    return any(idx.get("name") == name for idx in indexes)


def upgrade() -> None:
    bind = op.get_bind()
    inspector = inspect(bind)
    table_names = set(inspector.get_table_names())

    if "notes" in table_names and not _has_index(inspector, "notes", "ix_notes_domain"):
        op.create_index("ix_notes_domain", "notes", ["domain"])

    if "tags" in table_names and not _has_index(inspector, "tags", "ix_tags_name"):
        op.create_index("ix_tags_name", "tags", ["name"])

    if "note_tags" in table_names and not _has_index(inspector, "note_tags", "ix_note_tags_tag_id"):
        op.create_index("ix_note_tags_tag_id", "note_tags", ["tag_id"])


def downgrade() -> None:
    bind = op.get_bind()
    inspector = inspect(bind)
    table_names = set(inspector.get_table_names())

    if "note_tags" in table_names and _has_index(inspector, "note_tags", "ix_note_tags_tag_id"):
        op.drop_index("ix_note_tags_tag_id", table_name="note_tags")

    if "tags" in table_names and _has_index(inspector, "tags", "ix_tags_name"):
        op.drop_index("ix_tags_name", table_name="tags")

    if "notes" in table_names and _has_index(inspector, "notes", "ix_notes_domain"):
        op.drop_index("ix_notes_domain", table_name="notes")
