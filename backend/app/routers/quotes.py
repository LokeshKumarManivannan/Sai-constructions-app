"""Quote tiers (spec packages) and per-project quotes: draft -> sent -> accepted / changes asked -> new version.

Accepting a quote sets the project's contract value and, if the project has none yet, its payment
stages from the quote's payment plan. Sent versions never change; a revision is a new version."""

import uuid
from datetime import UTC, datetime

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func, select, update
from sqlalchemy.orm import Session

from app.auth.deps import require_owner, require_role
from app.db import get_db
from app.models import Milestone, Project, Quote, QuoteStatus, QuoteTier, Role, StoredFile, User
from app.schemas.quotes import ChangesIn, QuoteCreate, QuoteData, QuoteOut, TierIn, TierOut
from app.services import audit
from app.services.access import get_project_for
from app.services.quote_defaults import default_tiers
from app.services.quotes import normalise, photo_ids, quote_out, strip_urls, totals, with_photo_urls

router = APIRouter(tags=["quotes"])
owner_or_customer = require_role(Role.owner, Role.customer)


# ---------- tiers ----------
def _tier_out(t: QuoteTier) -> TierOut:
    out = TierOut.model_validate(t)
    with_photo_urls(out.sections)
    return out


def _check_photos(db: Session, ids: set[uuid.UUID]) -> None:
    if ids and db.scalar(select(func.count()).select_from(StoredFile).where(StoredFile.id.in_(ids))) != len(ids):
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "photo not found")


@router.get("/quote-tiers", response_model=list[TierOut])
def list_tiers(db: Session = Depends(get_db), owner: User = Depends(require_owner)):
    if db.scalar(select(func.count()).select_from(QuoteTier)) == 0:
        for t in default_tiers():
            db.add(QuoteTier(**t))
        db.commit()
    return [_tier_out(t) for t in db.scalars(select(QuoteTier).where(QuoteTier.active.is_(True)).order_by(QuoteTier.seq, QuoteTier.name))]


@router.post("/quote-tiers", response_model=TierOut, status_code=201)
def create_tier(body: TierIn, db: Session = Depends(get_db), owner: User = Depends(require_owner)):
    _check_photos(db, photo_ids(body.sections))
    seq = (db.scalar(select(func.max(QuoteTier.seq))) or 0) + 1
    t = QuoteTier(**body.model_dump(mode="json"), seq=seq)
    strip_urls(t.sections)
    db.add(t)
    db.flush()
    audit.record(db, owner, "create", "quote_tier", t.id, after={"name": t.name})
    db.commit()
    return _tier_out(t)


@router.put("/quote-tiers/{tier_id}", response_model=TierOut)
def update_tier(tier_id: uuid.UUID, body: TierIn, db: Session = Depends(get_db), owner: User = Depends(require_owner)):
    t = db.get(QuoteTier, tier_id)
    if t is None or not t.active:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "tier not found")
    _check_photos(db, photo_ids(body.sections))
    before = {"name": t.name, "rate": t.rate_per_sqft_paise}
    data = body.model_dump(mode="json")
    strip_urls(data["sections"])
    for k, v in data.items():
        setattr(t, k, v)
    audit.record(db, owner, "update", "quote_tier", t.id, before=before, after={"name": t.name, "rate": t.rate_per_sqft_paise})
    db.commit()
    db.refresh(t)
    return _tier_out(t)


@router.delete("/quote-tiers/{tier_id}", status_code=204)
def remove_tier(tier_id: uuid.UUID, db: Session = Depends(get_db), owner: User = Depends(require_owner)):
    t = db.get(QuoteTier, tier_id)
    if t is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "tier not found")
    t.active = False  # quotes keep their own copy, so nothing breaks
    audit.record(db, owner, "update", "quote_tier", t.id, after={"active": False})
    db.commit()


# ---------- quotes ----------
def _quote(db: Session, user: User, quote_id: uuid.UUID) -> Quote:
    q = db.get(Quote, quote_id)
    if q is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "quote not found")
    get_project_for(db, user, q.project_id)
    if user.role != Role.owner and q.status == QuoteStatus.draft:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "quote not found")
    return q


def _status(q: Quote, *allowed: QuoteStatus) -> None:
    if q.status not in allowed:
        raise HTTPException(status.HTTP_409_CONFLICT, f"quote is {q.status.value}")


@router.get("/projects/{project_id}/quotes", response_model=list[QuoteOut])
def list_quotes(project_id: uuid.UUID, db: Session = Depends(get_db), user: User = Depends(owner_or_customer)):
    get_project_for(db, user, project_id)
    q = select(Quote).where(Quote.project_id == project_id).order_by(Quote.version.desc())
    if user.role != Role.owner:
        q = q.where(Quote.status != QuoteStatus.draft)
    return [quote_out(x) for x in db.scalars(q)]


@router.post("/projects/{project_id}/quotes", response_model=QuoteOut, status_code=201)
def create_quote(project_id: uuid.UUID, body: QuoteCreate, db: Session = Depends(get_db), owner: User = Depends(require_owner)):
    p = get_project_for(db, owner, project_id)
    latest = db.scalar(select(Quote).where(Quote.project_id == project_id).order_by(Quote.version.desc()).limit(1))
    if latest is not None and latest.status == QuoteStatus.draft:
        raise HTTPException(status.HTTP_409_CONFLICT, "there is already a draft")
    if latest is not None and latest.status == QuoteStatus.accepted:
        raise HTTPException(status.HTTP_409_CONFLICT, "the quote is already accepted; use extra work for changes")
    if body.tier_id is not None:
        t = db.get(QuoteTier, body.tier_id)
        if t is None or not t.active:
            raise HTTPException(status.HTTP_404_NOT_FOUND, "tier not found")
        prev = QuoteData.model_validate(latest.data) if latest else None
        d = QuoteData(
            tier_id=t.id, tier_name=t.name, rate_per_sqft_paise=t.rate_per_sqft_paise,
            sections=t.sections, extras=t.extras,
            # switching tier keeps the measurements, items, timeline and plan already typed in
            areas=prev.areas if prev else [], fixed=prev.fixed if prev else [],
            discount_paise=prev.discount_paise if prev else 0, discount_note=prev.discount_note if prev else "",
            start_date=prev.start_date if prev else p.start_date, phases=prev.phases if prev else [],
            payment=prev.payment if prev else QuoteData().payment, notes=prev.notes if prev else "",
        )
    elif latest is not None:
        d = QuoteData.model_validate(latest.data)
    else:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "pick a tier for the first quote")
    q = Quote(project_id=project_id, version=(latest.version + 1) if latest else 1, data=d.model_dump(mode="json"), created_by=owner.id)
    q.total_paise = totals(normalise(d))["total_paise"]
    db.add(q)
    db.flush()
    audit.record(db, owner, "create", "quote", q.id, after={"version": q.version})
    db.commit()
    return quote_out(q)


@router.put("/quotes/{quote_id}", response_model=QuoteOut)
def save_quote(quote_id: uuid.UUID, body: QuoteData, db: Session = Depends(get_db), owner: User = Depends(require_owner)):
    q = _quote(db, owner, quote_id)
    _status(q, QuoteStatus.draft)
    _check_photos(db, photo_ids(body.sections))
    d = normalise(body)
    q.data = d.model_dump(mode="json")
    strip_urls(q.data["sections"])
    q.total_paise = totals(d)["total_paise"]
    db.commit()
    return quote_out(q)


@router.delete("/quotes/{quote_id}", status_code=204)
def discard_draft(quote_id: uuid.UUID, db: Session = Depends(get_db), owner: User = Depends(require_owner)):
    q = _quote(db, owner, quote_id)
    _status(q, QuoteStatus.draft)
    db.delete(q)
    audit.record(db, owner, "delete", "quote", q.id, before={"version": q.version})
    db.commit()


@router.post("/quotes/{quote_id}/send", response_model=QuoteOut)
def send_quote(quote_id: uuid.UUID, db: Session = Depends(get_db), owner: User = Depends(require_owner)):
    q = _quote(db, owner, quote_id)
    _status(q, QuoteStatus.draft)
    d = QuoteData.model_validate(q.data)
    tot = totals(d)
    if tot["total_paise"] <= 0:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "the quote total is zero: add the area and rate")
    if not d.payment.rows:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "add the payment plan")
    if tot["payment_total_paise"] != tot["total_paise"]:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "the payment plan does not add up to the quote total")
    db.execute(
        update(Quote)
        .where(Quote.project_id == q.project_id, Quote.id != q.id, Quote.status.in_([QuoteStatus.sent, QuoteStatus.changes_requested]))
        .values(status=QuoteStatus.superseded)
    )
    q.status, q.sent_at = QuoteStatus.sent, datetime.now(UTC)
    audit.record(db, owner, "update", "quote", q.id, after={"status": "sent", "version": q.version, "total_paise": q.total_paise})
    db.commit()
    return quote_out(q)


@router.post("/quotes/{quote_id}/accept", response_model=QuoteOut)
def accept_quote(quote_id: uuid.UUID, db: Session = Depends(get_db), user: User = Depends(owner_or_customer)):
    """The customer accepts in the app, or the owner records that the customer said yes."""
    q = _quote(db, user, quote_id)
    _status(q, QuoteStatus.sent)
    d = QuoteData.model_validate(q.data)
    p = db.get(Project, q.project_id)
    before = {"contract_value_paise": p.contract_value_paise}
    q.status, q.decided_at, q.decided_by = QuoteStatus.accepted, datetime.now(UTC), user.id
    p.contract_value_paise = q.total_paise
    if db.scalar(select(func.count()).select_from(Milestone).where(Milestone.project_id == p.id)) == 0:
        for i, r in enumerate(d.payment.rows, start=1):
            db.add(Milestone(project_id=p.id, seq=i, name=(f"{r.label} · {r.when}" if r.when else r.label)[:120],
                             amount_due_paise=r.amount_paise, due_date=r.due_date))
    if d.start_date and p.start_date is None:
        p.start_date = d.start_date
    audit.record(db, user, "update", "quote", q.id, after={"status": "accepted", "version": q.version})
    audit.record(db, user, "update", "project", p.id, before=before, after={"contract_value_paise": p.contract_value_paise})
    db.commit()
    return quote_out(q)


@router.post("/quotes/{quote_id}/changes", response_model=QuoteOut)
def ask_changes(quote_id: uuid.UUID, body: ChangesIn, db: Session = Depends(get_db), user: User = Depends(require_role(Role.customer))):
    q = _quote(db, user, quote_id)
    _status(q, QuoteStatus.sent)
    q.status, q.decided_at, q.decided_by, q.customer_note = QuoteStatus.changes_requested, datetime.now(UTC), user.id, body.note
    audit.record(db, user, "update", "quote", q.id, after={"status": "changes_requested", "note": body.note})
    db.commit()
    return quote_out(q)
