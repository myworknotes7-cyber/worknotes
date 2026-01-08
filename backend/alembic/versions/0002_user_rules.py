"""user rules json

Revision ID: 0002_user_rules
Revises: 0001_init
Create Date: 2026-01-08
"""

from alembic import op
import sqlalchemy as sa

revision = "0002_user_rules"
down_revision = "0001_init"
branch_labels = None
depends_on = None

def upgrade():
    op.add_column("users", sa.Column("rules", sa.JSON, nullable=False, server_default=sa.text("'{}'::json")))
    op.alter_column("users", "rules", server_default=None)

def downgrade():
    op.drop_column("users", "rules")
