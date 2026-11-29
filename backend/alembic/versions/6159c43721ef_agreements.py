"""agreements

Revision ID: 6159c43721ef
Revises: 464012b577d4
Create Date: 2026-11-28 22:58:28.572210

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import JSONB


# revision identifiers, used by Alembic.
revision: str = '6159c43721ef'
down_revision: Union[str, Sequence[str], None] = '464012b577d4'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    op.create_table(
        "agreements",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("project_id", sa.Uuid(), sa.ForeignKey("projects.id"), nullable=False, index=True),
        sa.Column("quote_id", sa.Uuid(), sa.ForeignKey("quotes.id"), nullable=False),
        sa.Column("number", sa.String(20), nullable=False, unique=True),
        sa.Column("status", sa.Enum("draft", "ready", "signed", "void", name="agreement_status"), nullable=False),
        sa.Column("details", JSONB(), nullable=False),
        sa.Column("pdf_file_id", sa.Uuid(), sa.ForeignKey("files.id"), nullable=True),
        sa.Column("fingerprint", sa.String(64), nullable=True),
        sa.Column("verify_code", sa.String(24), nullable=False, unique=True),
        sa.Column("signatures", JSONB(), nullable=False, server_default="[]"),
        sa.Column("ready_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("signed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_by", sa.Uuid(), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )


def downgrade() -> None:
    """Downgrade schema."""
    op.drop_table("agreements")
    sa.Enum(name="agreement_status").drop(op.get_bind(), checkfirst=True)
