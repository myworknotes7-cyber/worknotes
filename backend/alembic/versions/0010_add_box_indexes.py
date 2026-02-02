"""add box summary indexes

Revision ID: 0010_add_box_indexes
Revises: 0009_add_notes_tags_indexes
Create Date: 2026-02-02
"""

from alembic import op
from sqlalchemy import inspect


revision = "0010_add_box_indexes"
down_revision = "0009_add_notes_tags_indexes"
branch_labels = None
depends_on = None


def _has_index(inspector, table: str, name: str) -> bool:
    try:
        indexes = inspector.get_indexes(table)
    except Exception:
        return False
    return any(idx.get("name") == name for idx in indexes)


def _has_index_on_columns(inspector, table: str, columns: list[str]) -> bool:
    try:
        indexes = inspector.get_indexes(table)
    except Exception:
        return False
    for idx in indexes:
        cols = idx.get("column_names") or []
        if list(cols) == columns:
            return True
    return False


def upgrade() -> None:
    bind = op.get_bind()
    inspector = inspect(bind)
    table_names = set(inspector.get_table_names())

    if "notes" in table_names and not _has_index(inspector, "notes", "ix_notes_status_user"):
        op.create_index("ix_notes_status_user", "notes", ["status", "user_id"])

    if "notes" in table_names and not _has_index(inspector, "notes", "ix_notes_created_at"):
        op.create_index("ix_notes_created_at", "notes", ["created_at"])

    if "note_tags" in table_names:
        if not _has_index(inspector, "note_tags", "ix_note_tags_note_id") and not _has_index_on_columns(
            inspector,
            "note_tags",
            ["note_id"],
        ):
            op.create_index("ix_note_tags_note_id", "note_tags", ["note_id"])


def downgrade() -> None:
    bind = op.get_bind()
    inspector = inspect(bind)
    table_names = set(inspector.get_table_names())

    if "note_tags" in table_names and _has_index(inspector, "note_tags", "ix_note_tags_note_id"):
        op.drop_index("ix_note_tags_note_id", table_name="note_tags")

    if "notes" in table_names and _has_index(inspector, "notes", "ix_notes_created_at"):
        op.drop_index("ix_notes_created_at", table_name="notes")

    if "notes" in table_names and _has_index(inspector, "notes", "ix_notes_status_user"):
        op.drop_index("ix_notes_status_user", table_name="notes")
