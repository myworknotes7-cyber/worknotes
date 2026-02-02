"""domain rules

Revision ID: 0003_domain_rules
Revises: 0002_user_rules
Create Date: 2026-01-08
"""

from alembic import op
import sqlalchemy as sa

revision = "0003_domain_rules"
down_revision = "0002_user_rules"
branch_labels = None
depends_on = None

def upgrade():
    dialect = op.get_context().dialect.name
    op.create_table(
        "domain_rules",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("user_id", sa.Integer, sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True),
        sa.Column("domain", sa.String(255), nullable=False),
        sa.Column("mode", sa.String(16), nullable=False, server_default="manual"),  # auto|suggest|manual
        sa.Column("tag_name", sa.String(64), nullable=False),
        sa.Column("include_subdomains", sa.Boolean, nullable=False, server_default=sa.text("true")),
        sa.Column("is_pinned", sa.Boolean, nullable=False, server_default=sa.text("true")),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("CURRENT_TIMESTAMP"), nullable=False),
    )
    op.create_index("ix_domain_rules_user_domain", "domain_rules", ["user_id", "domain"])
    if dialect == "sqlite":
        op.create_index(
            "uq_domain_rules_user_domain",
            "domain_rules",
            ["user_id", "domain"],
            unique=True,
        )
    else:
        op.create_unique_constraint("uq_domain_rules_user_domain", "domain_rules", ["user_id", "domain"])

def downgrade():
    dialect = op.get_context().dialect.name
    if dialect == "sqlite":
        op.drop_index("uq_domain_rules_user_domain", table_name="domain_rules")
    else:
        op.drop_constraint("uq_domain_rules_user_domain", "domain_rules", type_="unique")
    op.drop_index("ix_domain_rules_user_domain", table_name="domain_rules")
    op.drop_table("domain_rules")
