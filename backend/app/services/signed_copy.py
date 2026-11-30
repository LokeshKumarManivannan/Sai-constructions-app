"""The signed copy of an agreement: the PDF with the signature section filled in, filed under the project's
Documents (Contract) so both the owner and the customer find it there."""

import uuid

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import settings
from app.models import Agreement, AgreementStatus, DocGroup, Document, Quote, StoredFile, Visibility
from app.schemas.agreements import AgreementDetails
from app.schemas.quotes import QuoteData
from app.services.agreement_pdf import build_pdf
from app.services import storage
from app.services.files import new_storage_key

DOC_TYPE = "signed_agreement"


def verify_url(code: str) -> str:
    """Public page that confirms an agreement (the QR on every page points here)."""
    return f"{settings.api_base_url.rstrip('/')}/verify/{code}"


def file_signed_copy(db: Session, a: Agreement, by: uuid.UUID) -> None:
    q = db.get(Quote, a.quote_id)
    pdf = build_pdf(a.number, AgreementDetails.model_validate(a.details), QuoteData.model_validate(q.data), q.version,
                    verify_url(a.verify_code), signatures=a.signatures, sent_fingerprint=a.fingerprint)
    key = new_storage_key("application/pdf")
    storage.save(key, pdf, "application/pdf")
    f = StoredFile(project_id=a.project_id, original_name=f"Signed agreement {a.number}.pdf", content_type="application/pdf",
                   size_bytes=len(pdf), storage_key=key, uploaded_by=by)
    db.add(f)
    db.flush()
    db.add(Document(project_id=a.project_id, group=DocGroup.contract, doc_type=DOC_TYPE, title=f"Signed agreement {a.number}",
                    file_id=f.id, visibility=Visibility.customer, uploaded_by=by))
    db.flush()


def ensure_signed_copies(db: Session, project_id: uuid.UUID) -> bool:
    """File the signed copy for any signed agreement that does not have one yet. True if something was added."""
    added = False
    for a in db.scalars(select(Agreement).where(Agreement.project_id == project_id, Agreement.status == AgreementStatus.signed)):
        title = f"Signed agreement {a.number}"
        if db.scalar(select(Document.id).where(Document.project_id == project_id, Document.doc_type == DOC_TYPE, Document.title == title)) is None:
            signer = next((s.get("user_id") for s in reversed(a.signatures or []) if s.get("role") == "customer"), None)
            file_signed_copy(db, a, uuid.UUID(signer) if signer else a.created_by)
            added = True
    return added
