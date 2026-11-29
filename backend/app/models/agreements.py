import enum
import uuid
from datetime import datetime

from sqlalchemy import DateTime, Enum, ForeignKey, String
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.db import Base
from app.models.common import created_at_col, uuid_pk


class AgreementStatus(str, enum.Enum):
    draft = "draft"  # owner is preparing it; PDF can be remade
    ready = "ready"  # sent to the customer to read and sign; frozen
    signed = "signed"  # both signed (Aadhaar eSign)
    void = "void"  # replaced by a newer one


class Agreement(Base):
    """The construction agreement made from an accepted quote.

    `details` holds the parties, site and terms (app.schemas.agreements.AgreementDetails). The PDF is
    stored as a file; `fingerprint` is the SHA-256 of the PDF so a printout can be checked online via
    `verify_code` (printed as a QR code on every page)."""

    __tablename__ = "agreements"

    id: Mapped[uuid.UUID] = uuid_pk()
    project_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("projects.id"), index=True)
    quote_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("quotes.id"))
    number: Mapped[str] = mapped_column(String(20), unique=True)  # SC-2026-0007
    status: Mapped[AgreementStatus] = mapped_column(Enum(AgreementStatus, name="agreement_status"), default=AgreementStatus.draft)
    details: Mapped[dict] = mapped_column(JSONB)
    pdf_file_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("files.id"))
    fingerprint: Mapped[str | None] = mapped_column(String(64))
    verify_code: Mapped[str] = mapped_column(String(24), unique=True)
    signatures: Mapped[list] = mapped_column(JSONB, default=list)  # filled by the eSign step
    ready_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    signed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    created_by: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id"))
    created_at: Mapped[datetime] = created_at_col()
