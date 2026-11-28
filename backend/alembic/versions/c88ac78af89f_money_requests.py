"""money requests

Revision ID: c88ac78af89f
Revises: f5ac4e7b3832
Create Date: 2026-11-28 18:14:12.009487

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'c88ac78af89f'
down_revision: Union[str, Sequence[str], None] = 'f5ac4e7b3832'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    op.create_table(
        "money_requests",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("supervisor_id", sa.Uuid(), sa.ForeignKey("users.id"), nullable=False, index=True),
        sa.Column("project_id", sa.Uuid(), sa.ForeignKey("projects.id"), nullable=False, index=True),
        sa.Column("amount_paise", sa.BigInteger(), nullable=False),
        sa.Column("reason", sa.Text(), nullable=False),
        sa.Column("status", sa.Enum("pending", "given", "declined", "cancelled", name="money_request_status"), nullable=False, index=True),
        sa.Column("decided_by", sa.Uuid(), sa.ForeignKey("users.id"), nullable=True),
        sa.Column("decided_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("decline_note", sa.Text(), nullable=True),
        sa.Column("expense_id", sa.Uuid(), sa.ForeignKey("expenses.id"), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )


def downgrade() -> None:
    """Downgrade schema."""
    op.drop_table("money_requests")
    sa.Enum(name="money_request_status").drop(op.get_bind(), checkfirst=True)
