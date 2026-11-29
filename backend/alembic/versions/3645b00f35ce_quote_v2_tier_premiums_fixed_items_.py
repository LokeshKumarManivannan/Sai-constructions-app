"""quote v2: tier premiums, fixed items, customer tier

Revision ID: 3645b00f35ce
Revises: 6159c43721ef
Create Date: 2026-11-29 00:23:15.816978

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '3645b00f35ce'
down_revision: Union[str, Sequence[str], None] = '6159c43721ef'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


FIXED = ["Cement", "Steel (TMT bars)", "Walls", "Concrete", "Waterproofing", "Wires", "Points included",
         "Distribution board and MCBs", "Pipes", "Health faucet and angle valves", "Window grills", "Terrace finish",
         "Wall tiles above platform", "Bathroom doors", "Doors and windows polish"]


def upgrade() -> None:
    """Upgrade schema."""
    op.add_column("quote_tiers", sa.Column("premium_per_sqft_paise", sa.BigInteger(), nullable=False, server_default="0"))
    op.add_column("catalog_items", sa.Column("tiered", sa.Boolean(), nullable=False, server_default=sa.true()))
    op.add_column("quotes", sa.Column("customer_tier", sa.Integer(), nullable=True))
    # Tier 2 adds ₹400 per sq.ft, Tier 3 ₹800 (in paise); the construction standard is the same in every tier
    op.execute("UPDATE quote_tiers SET premium_per_sqft_paise = CASE level WHEN 2 THEN 40000 WHEN 3 THEN 80000 ELSE 0 END")
    names = ", ".join("'" + n.replace("'", "''") + "'" for n in FIXED)
    op.execute(f"UPDATE catalog_items SET tiered = false WHERE name IN ({names})")


def downgrade() -> None:
    """Downgrade schema."""
    op.drop_column("quotes", "customer_tier")
    op.drop_column("catalog_items", "tiered")
    op.drop_column("quote_tiers", "premium_per_sqft_paise")
