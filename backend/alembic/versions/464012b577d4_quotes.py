"""quotes and catalog

Revision ID: 464012b577d4
Revises: c88ac78af89f
Create Date: 2026-11-28 18:37:31.367348

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import JSONB


# revision identifiers, used by Alembic.
revision: str = '464012b577d4'
down_revision: Union[str, Sequence[str], None] = 'c88ac78af89f'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    op.create_table(
        "quote_tiers",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("level", sa.Integer(), nullable=False, unique=True),
        sa.Column("name", sa.String(80), nullable=False),
        sa.Column("rate_per_sqft_paise", sa.BigInteger(), nullable=False, server_default="0"),
        sa.Column("note", sa.Text(), nullable=False, server_default=""),
        sa.Column("extras", JSONB(), nullable=False, server_default="[]"),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )
    op.create_table(
        "catalog_items",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("grp", sa.String(80), nullable=False),
        sa.Column("grp_seq", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("seq", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("name", sa.String(120), nullable=False),
        sa.Column("per", sa.String(20), nullable=False),
        sa.Column("addon", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("note", sa.Text(), nullable=False, server_default=""),
        sa.Column("standard", JSONB(), nullable=False, server_default="{}"),
        sa.UniqueConstraint("grp", "name"),
    )
    op.create_table(
        "catalog_options",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("item_id", sa.Uuid(), sa.ForeignKey("catalog_items.id", ondelete="CASCADE"), nullable=False, index=True),
        sa.Column("name", sa.String(80), nullable=False),
        sa.Column("seq", sa.Integer(), nullable=False, server_default="0"),
        sa.UniqueConstraint("item_id", "name"),
    )
    op.create_table(
        "catalog_variants",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("option_id", sa.Uuid(), sa.ForeignKey("catalog_options.id", ondelete="CASCADE"), nullable=False, index=True),
        sa.Column("tier", sa.Integer(), nullable=False),
        sa.Column("brand", sa.String(120), nullable=False, server_default=""),
        sa.Column("model", sa.String(160), nullable=False, server_default=""),
        sa.Column("spec", sa.Text(), nullable=False, server_default=""),
        sa.Column("price_paise", sa.BigInteger(), nullable=False, server_default="0"),
        sa.Column("photo_file_id", sa.Uuid(), sa.ForeignKey("files.id"), nullable=True),
        sa.Column("photo_link", sa.Text(), nullable=True),
        sa.Column("link", sa.Text(), nullable=True),
        sa.UniqueConstraint("option_id", "tier"),
    )
    op.create_table(
        "quotes",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("project_id", sa.Uuid(), sa.ForeignKey("projects.id"), nullable=False, index=True),
        sa.Column("version", sa.Integer(), nullable=False),
        sa.Column("status", sa.Enum("draft", "sent", "changes_requested", "accepted", "superseded", name="quote_status"), nullable=False),
        sa.Column("data", JSONB(), nullable=False),
        sa.Column("total_paise", sa.BigInteger(), nullable=False, server_default="0"),
        sa.Column("sent_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("decided_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("decided_by", sa.Uuid(), sa.ForeignKey("users.id"), nullable=True),
        sa.Column("customer_note", sa.Text(), nullable=True),
        sa.Column("customer_choices", JSONB(), nullable=True),
        sa.Column("created_by", sa.Uuid(), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.UniqueConstraint("project_id", "version"),
    )


def downgrade() -> None:
    """Downgrade schema."""
    op.drop_table("quotes")
    op.drop_table("catalog_variants")
    op.drop_table("catalog_options")
    op.drop_table("catalog_items")
    op.drop_table("quote_tiers")
    sa.Enum(name="quote_status").drop(op.get_bind(), checkfirst=True)
