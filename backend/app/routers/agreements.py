"""Construction agreement made from the accepted quote: prepare (PDF) -> send to customer -> signed.

The PDF's SHA-256 is kept as its fingerprint; every page prints a QR code to /verify/<code>, a public
page that says whether this agreement is current and offers the original for comparison."""

import hashlib
import html
import secrets
import uuid
from datetime import UTC, date, datetime

from fastapi import APIRouter, Depends, HTTPException, Request, status
from pydantic import BaseModel, Field
from fastapi.responses import HTMLResponse
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.auth.deps import require_owner, require_role
from app.config import settings
from app.db import get_db
from app.models import Agreement, AgreementStatus, Customer, DocGroup, Document, Project, ProjectStatus, Visibility, Quote, QuoteStatus, Role, StoredFile, User
from app.schemas.agreements import AgreementDetails, AgreementOut, Party
from app.schemas.quotes import QuoteData
from app.services import audit, storage
from app.services.access import get_project_for
from app.services.agreement_pdf import build_pdf
from app.services.files import new_storage_key, signed_url

router = APIRouter(tags=["agreements"])
owner_or_customer = require_role(Role.owner, Role.customer)


def verify_url(code: str) -> str:
    return f"{settings.api_base_url.rstrip('/')}/verify/{code}"


def _out(a: Agreement) -> AgreementOut:
    return AgreementOut.model_validate(a).model_copy(update={"verify_url": verify_url(a.verify_code), "pdf_url": signed_url(a.pdf_file_id)})


def _accepted_quote(db: Session, project_id: uuid.UUID) -> Quote:
    q = db.scalar(select(Quote).where(Quote.project_id == project_id, Quote.status == QuoteStatus.accepted))
    if q is None:
        raise HTTPException(status.HTTP_409_CONFLICT, "the customer has not accepted a quote yet")
    return q


def _render(db: Session, a: Agreement, owner: User) -> None:
    """(Re)make the PDF for a draft and store it."""
    q = db.get(Quote, a.quote_id)
    pdf = build_pdf(a.number, AgreementDetails.model_validate(a.details), QuoteData.model_validate(q.data), q.version, verify_url(a.verify_code))
    key = new_storage_key("application/pdf")
    storage.save(key, pdf, "application/pdf")
    f = StoredFile(project_id=a.project_id, original_name=f"Agreement {a.number}.pdf", content_type="application/pdf",
                   size_bytes=len(pdf), storage_key=key, uploaded_by=owner.id)
    db.add(f)
    db.flush()
    a.pdf_file_id, a.fingerprint = f.id, hashlib.sha256(pdf).hexdigest()


def _file_signed_copy(db: Session, a: Agreement, signer: User) -> None:
    """Make the signed copy (signature section filled in) and put it in the project's Documents for both sides."""
    q = db.get(Quote, a.quote_id)
    pdf = build_pdf(a.number, AgreementDetails.model_validate(a.details), QuoteData.model_validate(q.data), q.version,
                    verify_url(a.verify_code), signatures=a.signatures, sent_fingerprint=a.fingerprint)
    key = new_storage_key("application/pdf")
    storage.save(key, pdf, "application/pdf")
    f = StoredFile(project_id=a.project_id, original_name=f"Signed agreement {a.number}.pdf", content_type="application/pdf",
                   size_bytes=len(pdf), storage_key=key, uploaded_by=signer.id)
    db.add(f)
    db.flush()
    db.add(Document(project_id=a.project_id, group=DocGroup.contract, doc_type="signed_agreement", title=f"Signed agreement {a.number}",
                    file_id=f.id, visibility=Visibility.customer, uploaded_by=signer.id))


@router.get("/projects/{project_id}/agreements", response_model=list[AgreementOut])
def list_agreements(project_id: uuid.UUID, db: Session = Depends(get_db), user: User = Depends(owner_or_customer)):
    get_project_for(db, user, project_id)
    q = select(Agreement).where(Agreement.project_id == project_id).order_by(Agreement.created_at.desc())
    if user.role != Role.owner:
        q = q.where(Agreement.status.in_([AgreementStatus.ready, AgreementStatus.signed]))
    return [_out(a) for a in db.scalars(q)]


@router.get("/projects/{project_id}/agreement-defaults", response_model=AgreementDetails)
def defaults(project_id: uuid.UUID, db: Session = Depends(get_db), owner: User = Depends(require_owner)):
    """Prefill: contractor from the last agreement (or the owner), customer and site from the project."""
    p = get_project_for(db, owner, project_id)
    last = db.scalar(select(Agreement).order_by(Agreement.created_at.desc()).limit(1))
    c = db.get(Customer, p.customer_id)
    base = AgreementDetails.model_validate(last.details) if last else None
    return AgreementDetails(
        agreement_date=date.today(),
        place=base.place if base else "Chennai",
        contractor=base.contractor if base else Party(name=owner.full_name),
        business_name=base.business_name if base else "Sai Constructions",
        owner=Party(name=c.name if c else "", address=(c.address or "") if c else ""),
        site_address=p.site_address or "",
        terms=base.terms if base else AgreementDetails.model_fields["terms"].default_factory(),
    )


@router.post("/projects/{project_id}/agreements", response_model=AgreementOut, status_code=201)
def prepare(project_id: uuid.UUID, body: AgreementDetails, db: Session = Depends(get_db), owner: User = Depends(require_owner)):
    """Make the agreement PDF from the accepted quote. Calling again while it is a draft remakes it."""
    get_project_for(db, owner, project_id)
    q = _accepted_quote(db, project_id)
    live = db.scalar(select(Agreement).where(Agreement.project_id == project_id, Agreement.status != AgreementStatus.void))
    if live is not None and live.status != AgreementStatus.draft:
        raise HTTPException(status.HTTP_409_CONFLICT, f"the agreement is already {live.status.value}; cancel it to make a new one")
    if live is None:
        year = date.today().year
        n = db.scalar(select(func.count()).select_from(Agreement).where(Agreement.number.like(f"SC-{year}-%"))) + 1
        live = Agreement(project_id=project_id, quote_id=q.id, number=f"SC-{year}-{n:04d}", verify_code=secrets.token_urlsafe(9),
                         created_by=owner.id, details={})
        db.add(live)
    live.quote_id, live.details = q.id, body.model_dump(mode="json")
    db.flush()
    _render(db, live, owner)
    audit.record(db, owner, "update", "agreement", live.id, after={"number": live.number, "fingerprint": live.fingerprint})
    db.commit()
    return _out(live)


def _get(db: Session, user: User, agreement_id: uuid.UUID) -> Agreement:
    a = db.get(Agreement, agreement_id)
    if a is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "agreement not found")
    get_project_for(db, user, a.project_id)
    return a


@router.post("/agreements/{agreement_id}/send", response_model=AgreementOut)
def send(agreement_id: uuid.UUID, db: Session = Depends(get_db), owner: User = Depends(require_owner)):
    a = _get(db, owner, agreement_id)
    if a.status != AgreementStatus.draft:
        raise HTTPException(status.HTTP_409_CONFLICT, f"agreement is {a.status.value}")
    a.status, a.ready_at = AgreementStatus.ready, datetime.now(UTC)
    d = AgreementDetails.model_validate(a.details)
    a.signatures = [{"role": "contractor", "name": d.contractor.name, "user_id": str(owner.id), "phone": owner.phone,
                     "at": a.ready_at.isoformat(timespec="seconds"), "method": "in-app (checked and sent)", "fingerprint": a.fingerprint}]
    audit.record(db, owner, "update", "agreement", a.id, after={"status": "ready", "fingerprint": a.fingerprint})
    db.commit()
    return _out(a)


@router.post("/agreements/{agreement_id}/void", response_model=AgreementOut)
def void(agreement_id: uuid.UUID, db: Session = Depends(get_db), owner: User = Depends(require_owner)):
    a = _get(db, owner, agreement_id)
    if a.status == AgreementStatus.signed:
        raise HTTPException(status.HTTP_409_CONFLICT, "a signed agreement cannot be cancelled here")
    a.status = AgreementStatus.void
    audit.record(db, owner, "update", "agreement", a.id, after={"status": "void"})
    db.commit()
    return _out(a)


class SignIn(BaseModel):
    name: str = Field(min_length=2, max_length=120)  # typed full name
    agree: bool


@router.post("/agreements/{agreement_id}/sign", response_model=AgreementOut)
def sign(agreement_id: uuid.UUID, body: SignIn, request: Request, db: Session = Depends(get_db), user: User = Depends(require_role(Role.customer))):
    """The customer signs in the app: typed name + "I have read and agree", with time and IP. Aadhaar eSign will
    replace this method; the record format stays the same."""
    a = _get(db, user, agreement_id)
    if a.status != AgreementStatus.ready:
        raise HTTPException(status.HTTP_409_CONFLICT, f"agreement is {a.status.value}")
    if not body.agree:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "tick that you have read and agree")
    now = datetime.now(UTC)
    a.signatures = [*a.signatures, {"role": "customer", "name": body.name.strip(), "user_id": str(user.id), "phone": user.phone,
                                    "at": now.isoformat(timespec="seconds"), "method": "in-app (typed name and consent)",
                                    "ip": request.client.host if request.client else None, "fingerprint": a.fingerprint}]
    a.status, a.signed_at = AgreementStatus.signed, now
    _file_signed_copy(db, a, user)
    p = db.get(Project, a.project_id)
    if p.status == ProjectStatus.quote:
        p.status = ProjectStatus.contract_signed
    audit.record(db, user, "update", "agreement", a.id, after={"status": "signed", "fingerprint": a.fingerprint})
    db.commit()
    return _out(a)


# ---------- where the customer stands ----------
@router.get("/projects/{project_id}/journey")
def journey(project_id: uuid.UUID, db: Session = Depends(get_db), user: User = Depends(owner_or_customer)) -> dict:
    """Where the job stands before work: step is one of awaiting_quote, quote_ready, changes_sent, final_ready,
    agreement_preparing, sign_agreement, signed, work, handed_over. `dates` has when each step was reached."""
    p = get_project_for(db, user, project_id)
    iso = lambda d: d.isoformat() if d else None  # noqa: E731
    quotes = list(db.scalars(select(Quote).where(Quote.project_id == project_id, Quote.status != QuoteStatus.draft).order_by(Quote.version)))
    a = db.scalar(select(Agreement).where(Agreement.project_id == project_id, Agreement.status != AgreementStatus.void).order_by(Agreement.created_at.desc()).limit(1))
    finals = [q for q in quotes if QuoteData.model_validate(q.data).final]
    accepted = next((q for q in quotes if q.status == QuoteStatus.accepted), None)
    dates = {
        "awaiting_quote": iso(p.created_at),
        "quote_ready": iso(quotes[0].sent_at) if quotes else None,
        "final_ready": iso(finals[-1].sent_at) if finals else None,
        "agreement_preparing": iso(accepted.decided_at) if accepted else None,
        "sign_agreement": iso(a.ready_at) if a else None,
        "signed": iso(a.signed_at) if a else None,
    }
    if p.status == ProjectStatus.in_progress:
        return {"step": "work", "dates": dates}
    if p.status in (ProjectStatus.handed_over, ProjectStatus.closed):
        return {"step": "handed_over", "dates": dates}
    if (a is not None and a.status == AgreementStatus.signed) or p.status == ProjectStatus.contract_signed:
        return {"step": "signed", "dates": dates}
    q = quotes[-1] if quotes else None
    if q is None:
        step = "awaiting_quote"
    elif q.status == QuoteStatus.accepted:
        step = "sign_agreement" if a is not None and a.status == AgreementStatus.ready else "agreement_preparing"
    elif q.status == QuoteStatus.changes_requested:
        step = "changes_sent"
    else:
        step = "final_ready" if QuoteData.model_validate(q.data).final else "quote_ready"
    return {"step": step, "dates": dates}


# ---------- public verification (no login): what the QR code on the printout opens ----------
STATUS_TEXT = {
    AgreementStatus.draft: ("Draft", "This agreement is still being prepared. It is not final.", "#A8660F"),
    AgreementStatus.ready: ("Sent for signing", "This is the current agreement. It has not been signed electronically yet.", "#A8660F"),
    AgreementStatus.signed: ("Signed", "This agreement was signed in the Sai Constructions app by both parties.", "#2F8F5B"),
    AgreementStatus.void: ("Cancelled", "This agreement was cancelled and replaced. Do not rely on this copy.", "#C2352B"),
}


@router.get("/verify/{code}", response_class=HTMLResponse, include_in_schema=False)
def verify(code: str, db: Session = Depends(get_db)):
    a = db.scalar(select(Agreement).where(Agreement.verify_code == code))
    if a is None:
        body = "<h1>Not found</h1><p>No Sai Constructions agreement has this code. The printout may not be genuine.</p>"
        return HTMLResponse(_page(body), status_code=404)
    d = AgreementDetails.model_validate(a.details)
    label, note, color = STATUS_TEXT[a.status]
    when = a.signed_at or a.ready_at or a.created_at
    rows = [("Agreement", a.number), ("Date", d.agreement_date.strftime("%d %B %Y")),
            ("Between", f"{d.contractor.name} ({d.business_name}) and {d.owner.name}"), ("Site", d.site_address),
            ("Status updated", when.strftime("%d %b %Y, %H:%M UTC")), ("Fingerprint", (a.fingerprint or "")[:16].upper())]
    for s in a.signatures or []:
        rows.append((f"Signed by {s.get('name', '')} ({s.get('role', '')})", f"{s.get('at', '')} · {s.get('method', '')}"))
    table = "".join(f"<tr><td>{html.escape(k)}</td><td>{html.escape(str(v))}</td></tr>" for k, v in rows)
    link = signed_url(a.pdf_file_id) if a.status != AgreementStatus.void else None
    body = (f"<p class='tag' style='background:{color}'>{label}</p><h1>Sai Constructions agreement</h1><p>{note}</p>"
            f"<table>{table}</table>"
            + (f"<p><a href='{html.escape(link)}'>Open the original PDF</a> and compare it with the printout page by page.</p>" if link else ""))
    return HTMLResponse(_page(body))


def _page(body: str) -> str:
    return ("<!doctype html><html><head><meta charset='utf-8'><meta name='viewport' content='width=device-width,initial-scale=1'>"
            "<title>Verify agreement · Sai Constructions</title><style>body{font-family:system-ui,sans-serif;max-width:560px;margin:32px auto;padding:0 16px;color:#111;background:#F0EFED}"
            "h1{font-size:22px}table{width:100%;border-collapse:collapse;background:#fff;border-radius:12px;overflow:hidden}td{padding:10px 12px;border-bottom:1px solid #E3E0DC;vertical-align:top}"
            "td:first-child{color:#76716C;width:40%}.tag{display:inline-block;color:#fff;padding:4px 12px;border-radius:999px;font-weight:600}a{color:#E8642C;font-weight:600}</style></head>"
            f"<body>{body}</body></html>")
