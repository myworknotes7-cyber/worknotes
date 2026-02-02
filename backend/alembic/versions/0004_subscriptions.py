"""subscriptions & billing events

Revision ID: 0004_subscriptions
Revises: 0003_domain_rules
Create Date: 2026-01-08
"""

from alembic import op
import sqlalchemy as sa


revision = "0004_subscriptions"
down_revision = "0003_domain_rules"
branch_labels = None
depends_on = None


def upgrade():
    dialect = op.get_context().dialect.name
    default_json = sa.text("'{}'::json") if dialect == "postgresql" else sa.text("'{}'")
    op.create_table(
        "subscriptions",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("user_id", sa.Integer, sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True),
        sa.Column("provider", sa.String(16), nullable=False, server_default="tribute"),
        sa.Column("plan", sa.String(16), nullable=False, server_default="free"),
        sa.Column("status", sa.String(16), nullable=False, server_default="inactive"),
        sa.Column("current_period_end", sa.DateTime(timezone=True), nullable=True),
        sa.Column("external_id", sa.String(128), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("CURRENT_TIMESTAMP"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("CURRENT_TIMESTAMP"), nullable=False),
        sa.Column("raw", sa.JSON, nullable=False, server_default=default_json),
    )
    if dialect == "sqlite":
        op.create_index(
            "uq_subscriptions_user_provider",
            "subscriptions",
            ["user_id", "provider"],
            unique=True,
        )
    else:
        op.create_unique_constraint("uq_subscriptions_user_provider", "subscriptions", ["user_id", "provider"])
    op.create_index("ix_subscriptions_user_provider", "subscriptions", ["user_id", "provider"])

    op.create_table(
        "billing_events",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("provider", sa.String(16), nullable=False),
        sa.Column("event_key", sa.String(128), nullable=False),
        sa.Column("received_at", sa.DateTime(timezone=True), server_default=sa.text("CURRENT_TIMESTAMP"), nullable=False),
        sa.Column("payload", sa.JSON, nullable=False, server_default=default_json),
    )
    if dialect == "sqlite":
        op.create_index(
            "uq_billing_events_provider_event_key",
            "billing_events",
            ["provider", "event_key"],
            unique=True,
        )
    else:
        op.create_unique_constraint("uq_billing_events_provider_event_key", "billing_events", ["provider", "event_key"])
    op.create_index("ix_billing_events_provider_event_key", "billing_events", ["provider", "event_key"])


def downgrade():
    dialect = op.get_context().dialect.name
    op.drop_index("ix_billing_events_provider_event_key", table_name="billing_events")
    if dialect == "sqlite":
        op.drop_index("uq_billing_events_provider_event_key", table_name="billing_events")
    else:
        op.drop_constraint("uq_billing_events_provider_event_key", "billing_events", type_="unique")
    op.drop_table("billing_events")

    op.drop_index("ix_subscriptions_user_provider", table_name="subscriptions")
    if dialect == "sqlite":
        op.drop_index("uq_subscriptions_user_provider", table_name="subscriptions")
    else:
        op.drop_constraint("uq_subscriptions_user_provider", "subscriptions", type_="unique")
    op.drop_table("subscriptions")
