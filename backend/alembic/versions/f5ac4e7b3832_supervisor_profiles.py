"""supervisor profiles

Revision ID: f5ac4e7b3832
Revises: e3143cb45a01
Create Date: 2026-11-28 17:29:10.455718

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'f5ac4e7b3832'
down_revision: Union[str, Sequence[str], None] = 'e3143cb45a01'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    op.create_table(
        "supervisor_profiles",
        sa.Column("user_id", sa.Uuid(), sa.ForeignKey("users.id"), primary_key=True),
        sa.Column("work_role", sa.String(20), nullable=False, server_default="other"),
        sa.Column("id_type", sa.String(20), nullable=True),
        sa.Column("id_number", sa.String(40), nullable=True),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )


def downgrade() -> None:
    """Downgrade schema."""
    op.drop_table("supervisor_profiles")
