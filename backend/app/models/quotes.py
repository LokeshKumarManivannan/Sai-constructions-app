import enum
import uuid
from datetime import datetime

from sqlalchemy import BigInteger, Boolean, DateTime, Enum, ForeignKey, Integer, String, Text, UniqueConstraint, func
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.db import Base
from app.models.common import created_at_col, uuid_pk


class QuoteTier(Base):
    """A spec package (Tier 1/2/3): rate per sq.ft plus what is included, with brands, photos and links.

    `sections` and `extras` are JSON validated by app.schemas.quotes (TierSection / ExtraLine)."""

    __tablename__ = "quote_tiers"

    id: Mapped[uuid.UUID] = uuid_pk()
    name: Mapped[str] = mapped_column(String(80))
    rate_per_sqft_paise: Mapped[int] = mapped_column(BigInteger, default=0)
    note: Mapped[str] = mapped_column(Text, default="")
    sections: Mapped[list] = mapped_column(JSONB, default=list)
    extras: Mapped[list] = mapped_column(JSONB, default=list)
    seq: Mapped[int] = mapped_column(Integer, default=0)
    active: Mapped[bool] = mapped_column(Boolean, default=True)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())


class QuoteStatus(str, enum.Enum):
    draft = "draft"
    sent = "sent"
    changes_requested = "changes_requested"
    accepted = "accepted"
    superseded = "superseded"  # a newer version was sent


class Quote(Base):
    """One version of a project's quote. Sent versions are frozen; a revision is a new version.

    `data` is the whole quote (tier snapshot, areas, items, timeline, payment plan), validated by
    app.schemas.quotes.QuoteData. `total_paise` is computed on the server from it."""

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
    created_by: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id"))
    created_at: Mapped[datetime] = created_at_col()
