import enum
import uuid
from datetime import datetime

from sqlalchemy import BigInteger, Boolean, DateTime, Enum, ForeignKey, Integer, String, Text, UniqueConstraint, func
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.db import Base
from app.models.common import created_at_col, uuid_pk


class QuoteTier(Base):
    """Tier 1/2/3: what is standard in each tier, and how much the tier adds per sq.ft to the project's floor rates."""

    __tablename__ = "quote_tiers"

    id: Mapped[uuid.UUID] = uuid_pk()
    level: Mapped[int] = mapped_column(Integer, unique=True)  # 1, 2, 3
    name: Mapped[str] = mapped_column(String(80))
    rate_per_sqft_paise: Mapped[int] = mapped_column(BigInteger, default=0)  # no longer used: floor rates are per project
    premium_per_sqft_paise: Mapped[int] = mapped_column(BigInteger, default=0)  # added to the project's floor rates
    note: Mapped[str] = mapped_column(Text, default="")
    extras: Mapped[list] = mapped_column(JSONB, default=list)  # not included / extra rates (app.schemas.quotes.ExtraLine)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())


class CatalogItem(Base):
    """One thing that goes into a house (western closet, windows, sump…), in a group (Bathroom…)."""

    __tablename__ = "catalog_items"
    __table_args__ = (UniqueConstraint("grp", "name"),)

    id: Mapped[uuid.UUID] = uuid_pk()
    grp: Mapped[str] = mapped_column(String(80))
    grp_seq: Mapped[int] = mapped_column(Integer, default=0)
    seq: Mapped[int] = mapped_column(Integer, default=0)
    name: Mapped[str] = mapped_column(String(120))
    per: Mapped[str] = mapped_column(String(20))  # sqft | bathroom | bedroom | kitchen | window | floor | fixed | running_ft
    addon: Mapped[bool] = mapped_column(Boolean, default=False)  # not in the per-sq.ft price
    tiered: Mapped[bool] = mapped_column(Boolean, default=True)  # False: same in every tier, not a customer choice
    note: Mapped[str] = mapped_column(Text, default="")
    standard: Mapped[dict] = mapped_column(JSONB, default=dict)  # {"1": option name, "2": …, "3": …}


class CatalogOption(Base):
    """A type of the item: UPVC / Wood windows, Granite / Marble counter top."""

    __tablename__ = "catalog_options"
    __table_args__ = (UniqueConstraint("item_id", "name"),)

    id: Mapped[uuid.UUID] = uuid_pk()
    item_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("catalog_items.id", ondelete="CASCADE"), index=True)
    name: Mapped[str] = mapped_column(String(80))
    seq: Mapped[int] = mapped_column(Integer, default=0)


class CatalogVariant(Base):
    """What an option is in one tier: brand, model, price per unit, photo, link."""

    __tablename__ = "catalog_variants"
    __table_args__ = (UniqueConstraint("option_id", "tier"),)

    id: Mapped[uuid.UUID] = uuid_pk()
    option_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("catalog_options.id", ondelete="CASCADE"), index=True)
    tier: Mapped[int] = mapped_column(Integer)
    brand: Mapped[str] = mapped_column(String(120), default="")
    model: Mapped[str] = mapped_column(String(160), default="")
    spec: Mapped[str] = mapped_column(Text, default="")
    price_paise: Mapped[int] = mapped_column(BigInteger, default=0)
    photo_file_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("files.id"))
    photo_link: Mapped[str | None] = mapped_column(Text)  # an image on the web, when no photo is uploaded
    link: Mapped[str | None] = mapped_column(Text)


class QuoteStatus(str, enum.Enum):
    draft = "draft"
    sent = "sent"
    changes_requested = "changes_requested"
    accepted = "accepted"
    superseded = "superseded"  # a newer version was sent


class Quote(Base):
    """One version of a project's quote. Sent versions are frozen; a revision is a new version.

    `data` holds the whole quote (plan, areas, the choice for every item, timeline, payment plan) as a
    snapshot, validated by app.schemas.quotes.QuoteData, so later catalog edits never change a sent quote.
    `total_paise` is computed on the server."""

    __tablename__ = "quotes"
    __table_args__ = (UniqueConstraint("project_id", "version"),)

    id: Mapped[uuid.UUID] = uuid_pk()
    project_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("projects.id"), index=True)
    version: Mapped[int] = mapped_column(Integer)
    status: Mapped[QuoteStatus] = mapped_column(Enum(QuoteStatus, name="quote_status"), default=QuoteStatus.draft)
    data: Mapped[dict] = mapped_column(JSONB)
    total_paise: Mapped[int] = mapped_column(BigInteger, default=0)
    sent_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    decided_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    decided_by: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("users.id"))
    customer_note: Mapped[str | None] = mapped_column(Text)
    customer_tier: Mapped[int | None] = mapped_column(Integer)  # the tier the customer chose
    customer_choices: Mapped[list | None] = mapped_column(JSONB)  # what the customer picked in the app (app.schemas.quotes.Choice)
    created_by: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id"))
    created_at: Mapped[datetime] = created_at_col()
