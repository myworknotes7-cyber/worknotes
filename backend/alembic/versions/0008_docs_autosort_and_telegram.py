"""docs, autosort, file rules, telegram id

Revision ID: 0008_docs_autosort_and_telegram
Revises: 0007_add_note_domain
Create Date: 2026-01-28
"""

from alembic import op
import sqlalchemy as sa
from sqlalchemy import inspect


revision = "0008_docs_autosort_and_telegram"
down_revision = "0007_add_note_domain"
branch_labels = None
depends_on = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = inspect(bind)
    table_names = set(inspector.get_table_names())
    existing_indexes = {
        name
        for table in table_names
        for name in [idx.get("name") for idx in inspector.get_indexes(table)]
        if name
    }

    def _refresh_indexes(table: str) -> None:
        for idx in inspector.get_indexes(table):
            name = idx.get("name")
            if name:
                existing_indexes.add(name)

    def _create_index(name: str, table: str, columns: list[str], unique: bool = False) -> None:
        if name in existing_indexes:
            return
        op.create_index(name, table, columns, unique=unique)
        existing_indexes.add(name)

    if "users" in table_names:
        user_cols = {col["name"] for col in inspector.get_columns("users")}
        if "telegram_id" not in user_cols:
            op.add_column("users", sa.Column("telegram_id", sa.BigInteger(), nullable=True))
            _create_index("ix_users_telegram_id", "users", ["telegram_id"], unique=True)

    if "doc_folders" not in table_names:
        op.create_table(
            "doc_folders",
            sa.Column("id", sa.Integer, primary_key=True),
            sa.Column("user_id", sa.Integer, sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True),
            sa.Column("name", sa.String(255), nullable=False),
            sa.Column("sort_order", sa.Integer, nullable=False, server_default=sa.text("0")),
            sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("CURRENT_TIMESTAMP"), nullable=False),
            sa.UniqueConstraint("user_id", "name", name="uq_doc_folders_user_name"),
        )
        _refresh_indexes("doc_folders")
        _create_index("ix_doc_folders_user_id", "doc_folders", ["user_id"])

    if "docs" not in table_names:
        op.create_table(
            "docs",
            sa.Column("id", sa.Integer, primary_key=True),
            sa.Column("user_id", sa.Integer, sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True),
            sa.Column("title", sa.String(255), nullable=False),
            sa.Column("kind", sa.String(16), nullable=False),
            sa.Column("mime", sa.String(255), nullable=False),
            sa.Column("folder_id", sa.Integer, sa.ForeignKey("doc_folders.id", ondelete="SET NULL"), nullable=True),
            sa.Column("tg_file_id", sa.Text, nullable=True),
            sa.Column("file_name", sa.Text, nullable=True),
            sa.Column("size_bytes", sa.BigInteger, nullable=True),
            sa.Column("content", sa.Text, nullable=True),
            sa.Column("content_version", sa.Integer, nullable=False, server_default=sa.text("1")),
            sa.Column("content_updated_at", sa.DateTime(timezone=True), nullable=True),
            sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("CURRENT_TIMESTAMP"), nullable=False),
            sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("CURRENT_TIMESTAMP"), nullable=False),
        )
        _refresh_indexes("docs")
        _create_index("ix_docs_user_id", "docs", ["user_id"])
        _create_index("ix_docs_folder_id", "docs", ["folder_id"])

    if "pdf_cache_entries" not in table_names:
        op.create_table(
            "pdf_cache_entries",
            sa.Column("tg_file_id", sa.String(255), primary_key=True),
            sa.Column("file_path", sa.Text, nullable=False),
            sa.Column("size_bytes", sa.BigInteger, nullable=False, server_default=sa.text("0")),
            sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("CURRENT_TIMESTAMP"), nullable=False),
            sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("last_access_at", sa.DateTime(timezone=True), nullable=False),
        )
        _refresh_indexes("pdf_cache_entries")
        _create_index("ix_pdf_cache_entries_expires_at", "pdf_cache_entries", ["expires_at"])
        _create_index("ix_pdf_cache_entries_last_access_at", "pdf_cache_entries", ["last_access_at"])

    if "file_kind_rules" not in table_names:
        op.create_table(
            "file_kind_rules",
            sa.Column("id", sa.Integer, primary_key=True),
            sa.Column("user_id", sa.Integer, sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True),
            sa.Column("file_kind", sa.String(32), nullable=False),
            sa.Column("action", sa.String(32), nullable=False),
            sa.Column("target_id", sa.String(255), nullable=False),
            sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("CURRENT_TIMESTAMP"), nullable=False),
            sa.UniqueConstraint("user_id", "file_kind", "action", "target_id", name="uq_file_kind_rules_user_key"),
        )
        _refresh_indexes("file_kind_rules")
        _create_index("ix_file_kind_rules_user_id", "file_kind_rules", ["user_id"])

    if "observed_patterns" not in table_names:
        op.create_table(
            "observed_patterns",
            sa.Column("id", sa.Integer, primary_key=True),
            sa.Column("user_id", sa.Integer, sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True),
            sa.Column("file_kind", sa.String(32), nullable=False),
            sa.Column("action", sa.String(32), nullable=False),
            sa.Column("target_id", sa.String(255), nullable=False),
            sa.Column("count", sa.Integer, nullable=False, server_default=sa.text("0")),
            sa.Column("suggested_at", sa.DateTime(timezone=True), nullable=True),
            sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("CURRENT_TIMESTAMP"), nullable=False),
            sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("CURRENT_TIMESTAMP"), nullable=False),
            sa.UniqueConstraint(
                "user_id", "file_kind", "action", "target_id", name="uq_observed_patterns_user_key"
            ),
        )
        _refresh_indexes("observed_patterns")
        _create_index("ix_observed_patterns_user_id", "observed_patterns", ["user_id"])

    if "autosort_plans" not in table_names:
        op.create_table(
            "autosort_plans",
            sa.Column("id", sa.String(36), primary_key=True),
            sa.Column("user_id", sa.Integer, sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True),
            sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("CURRENT_TIMESTAMP"), nullable=False),
            sa.Column("payload", sa.JSON, nullable=False, server_default=sa.text("'{}'")),
        )
        _refresh_indexes("autosort_plans")
        _create_index("ix_autosort_plans_user_id", "autosort_plans", ["user_id"])

    if "autosort_runs" not in table_names:
        op.create_table(
            "autosort_runs",
            sa.Column("id", sa.String(36), primary_key=True),
            sa.Column("user_id", sa.Integer, sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True),
            sa.Column("plan_id", sa.String(36), nullable=True),
            sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("CURRENT_TIMESTAMP"), nullable=False),
            sa.Column("payload", sa.JSON, nullable=False, server_default=sa.text("'{}'")),
        )
        _refresh_indexes("autosort_runs")
        _create_index("ix_autosort_runs_user_id", "autosort_runs", ["user_id"])


def downgrade() -> None:
    bind = op.get_bind()
    inspector = inspect(bind)
    table_names = set(inspector.get_table_names())

    if "autosort_runs" in table_names:
        op.drop_index("ix_autosort_runs_user_id", table_name="autosort_runs")
        op.drop_table("autosort_runs")

    if "autosort_plans" in table_names:
        op.drop_index("ix_autosort_plans_user_id", table_name="autosort_plans")
        op.drop_table("autosort_plans")

    if "observed_patterns" in table_names:
        op.drop_index("ix_observed_patterns_user_id", table_name="observed_patterns")
        op.drop_table("observed_patterns")

    if "file_kind_rules" in table_names:
        op.drop_index("ix_file_kind_rules_user_id", table_name="file_kind_rules")
        op.drop_table("file_kind_rules")

    if "pdf_cache_entries" in table_names:
        op.drop_index("ix_pdf_cache_entries_last_access_at", table_name="pdf_cache_entries")
        op.drop_index("ix_pdf_cache_entries_expires_at", table_name="pdf_cache_entries")
        op.drop_table("pdf_cache_entries")

    if "docs" in table_names:
        op.drop_index("ix_docs_folder_id", table_name="docs")
        op.drop_index("ix_docs_user_id", table_name="docs")
        op.drop_table("docs")

    if "doc_folders" in table_names:
        op.drop_index("ix_doc_folders_user_id", table_name="doc_folders")
        op.drop_table("doc_folders")

    if "users" in table_names:
        user_cols = {col["name"] for col in inspector.get_columns("users")}
        if "telegram_id" in user_cols:
            op.drop_index("ix_users_telegram_id", table_name="users")
            op.drop_column("users", "telegram_id")
