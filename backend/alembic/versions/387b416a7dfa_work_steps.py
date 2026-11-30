"""work steps

Revision ID: 387b416a7dfa
Revises: 3645b00f35ce
Create Date: 2026-11-29 22:33:42.926621

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '387b416a7dfa'
down_revision: Union[str, Sequence[str], None] = '3645b00f35ce'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    op.add_column("trade_statuses", sa.Column("step", sa.String(length=40), nullable=True))
    # projects whose work already started but were never moved on
    op.execute("""UPDATE projects SET status = 'in_progress' WHERE status = 'contract_signed'
                  AND id IN (SELECT project_id FROM trade_statuses WHERE state <> 'not_started')""")


def downgrade() -> None:
    """Downgrade schema."""
    op.drop_column("trade_statuses", "step")
