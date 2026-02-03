"""add note folders

Revision ID: 0011_add_note_folders
Revises: 0010_add_box_indexes
Create Date: 2026-02-03
"""

from alembic import op
import sqlalchemy as sa
from sqlalchemy import inspect


revision = "0011_add_note_folders"
down_revision = "0010_add_box_indexes"
branch_labels = None
depends_on = None


def _has_column(inspector, table: str, name: str) -> bool:
    try:
        cols = inspector.get_columns(table)
    except Exception:
        return False
    return any(col.get("name") == name for col in cols)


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

    if "folders" not in table_names:
        op.create_table(
            "folders",
            sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
            sa.Column("name", sa.String(length=255), nullable=False),
            sa.Column("matcher_type", sa.String(length=32), nullable=False),
            sa.Column("matcher_value", sa.String(length=255), nullable=False),
            sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
            sa.UniqueConstraint("user_id", "name", name="uq_folders_user_name"),
        )
        op.create_index("ix_folders_user_id", "folders", ["user_id"])

    if "notes" in table_names and not _has_column(inspector, "notes", "folder_id"):
        with op.batch_alter_table("notes") as batch_op:
            batch_op.add_column(sa.Column("folder_id", sa.Integer(), nullable=True))
            batch_op.create_foreign_key(
                "fk_notes_folder_id_folders",
                "folders",
                ["folder_id"],
                ["id"],
                ondelete="SET NULL",
            )
            batch_op.create_index("ix_notes_folder_id", ["folder_id"])


def downgrade() -> None:
    bind = op.get_bind()
    inspector = inspect(bind)
    table_names = set(inspector.get_table_names())

    if "notes" in table_names and _has_column(inspector, "notes", "folder_id"):
        with op.batch_alter_table("notes") as batch_op:
            if _has_index(inspector, "notes", "ix_notes_folder_id"):
                batch_op.drop_index("ix_notes_folder_id")
            batch_op.drop_constraint("fk_notes_folder_id_folders", type_="foreignkey")
            batch_op.drop_column("folder_id")

    if "folders" in table_names:
        if _has_index(inspector, "folders", "ix_folders_user_id"):
            op.drop_index("ix_folders_user_id", table_name="folders")
        op.drop_table("folders")
