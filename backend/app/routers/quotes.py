"""Catalog (what goes into a house, options, three tiers), tiers, and per-project quotes.

Quote flow: draft -> sent -> accepted / changes asked -> new version. Accepting sets the project's
contract value and, if it has none yet, its payment stages from the quote's payment plan."""

import uuid
from datetime import UTC, date, datetime

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, status
from sqlalchemy import func, select, update
from sqlalchemy.orm import Session

from app.auth.deps import require_owner, require_role
from app.db import get_db
from app.models import CatalogItem, Milestone, Project, Quote, QuoteStatus, QuoteTier, Role, StoredFile, User
from app.schemas.quotes import CatalogOut, ChangesIn, Choice, ItemIn, PaymentPlan, PayRow, Pick, QuoteCreate, QuoteData, QuoteOut, TierIn, TierOut
from app.services import audit, catalog
from app.services.access import get_project_for
from app.services.catalog_seed import DEFAULT_STAGES
from app.services.quotes import apply_choices, apply_tier, normalise, quote_out, totals

router = APIRouter(tags=["quotes"])
owner_or_customer = require_role(Role.owner, Role.customer)


# ---------- catalog ----------
def _check_photos(db: Session, it: ItemIn) -> None:
    ids = {v.photo_file_id for o in it.options for v in o.variants if v.photo_file_id}
    if ids and db.scalar(select(func.count()).select_from(StoredFile).where(StoredFile.id.in_(ids))) != len(ids):
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "photo not found")


@router.get("/catalog", response_model=CatalogOut)
def get_catalog(db: Session = Depends(get_db), _: User = Depends(require_owner)):
    out = catalog.read(db)
    db.commit()  # first call seeds
    return out


@router.post("/catalog/items", response_model=CatalogOut, status_code=201)
def add_item(body: ItemIn, db: Session = Depends(get_db), owner: User = Depends(require_owner)):
    if db.scalar(select(CatalogItem).where(CatalogItem.grp == body.group, CatalogItem.name == body.name)):
        raise HTTPException(status.HTTP_409_CONFLICT, "this group already has an item with that name")
    _check_photos(db, body)
    row = catalog.save_item(db, body)
    audit.record(db, owner, "create", "catalog_item", row.id, after={"group": body.group, "name": body.name})
    db.commit()
    return catalog.read(db)


@router.put("/catalog/items/{item_id}", response_model=CatalogOut)
def edit_item(item_id: uuid.UUID, body: ItemIn, db: Session = Depends(get_db), owner: User = Depends(require_owner)):
    if db.get(CatalogItem, item_id) is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "item not found")
    clash = db.scalar(select(CatalogItem).where(CatalogItem.grp == body.group, CatalogItem.name == body.name, CatalogItem.id != item_id))
    if clash:
        raise HTTPException(status.HTTP_409_CONFLICT, "this group already has an item with that name")
    _check_photos(db, body)
    catalog.save_item(db, body, item_id)
    audit.record(db, owner, "update", "catalog_item", item_id, after=body.model_dump(mode="json"))
    db.commit()
    return catalog.read(db)


@router.delete("/catalog/items/{item_id}", response_model=CatalogOut)
def remove_item(item_id: uuid.UUID, db: Session = Depends(get_db), owner: User = Depends(require_owner)):
    row = db.get(CatalogItem, item_id)
    if row is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "item not found")
    audit.record(db, owner, "delete", "catalog_item", item_id, before={"group": row.grp, "name": row.name})
    db.delete(row)  # quotes keep their own copy
    db.commit()
    return catalog.read(db)


@router.put("/quote-tiers/{tier_id}", response_model=TierOut)
def update_tier(tier_id: uuid.UUID, body: TierIn, db: Session = Depends(get_db), owner: User = Depends(require_owner)):
    t = db.get(QuoteTier, tier_id)
    if t is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "tier not found")
    before = {"name": t.name, "premium": t.premium_per_sqft_paise}
    for k, v in body.model_dump(mode="json").items():
        setattr(t, k, v)
    audit.record(db, owner, "update", "quote_tier", t.id, before=before, after={"name": t.name, "premium": t.premium_per_sqft_paise})
    db.commit()
    return TierOut.model_validate(t)


@router.post("/catalog/spreadsheet", response_model=CatalogOut)
async def import_sheet(file: UploadFile = File(...), db: Session = Depends(get_db), owner: User = Depends(require_owner)):
    """Replace the catalog from the filled-in spreadsheet. All or nothing: any bad row and nothing changes."""
    try:
        items, tiers, extras = catalog.parse_xlsx(await file.read())
    except catalog.ImportError_ as e:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, {"problems": e.problems}) from None
    catalog.ensure_seeded(db)
    catalog.replace_items(db, items)
    for t in tiers:
        row = db.scalar(select(QuoteTier).where(QuoteTier.level == t["level"]))
        if row:
            row.name, row.premium_per_sqft_paise, row.note = t["name"], t["premium"], t["note"]
    if extras is not None:
        for row in db.scalars(select(QuoteTier)):
            row.extras = [e.model_dump() for e in extras]
    audit.record(db, owner, "update", "catalog", None, after={"imported_items": len(items)})
    db.commit()
    return catalog.read(db)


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


def _store(q: Quote, d: QuoteData) -> None:
    d = normalise(d)
    q.data = d.model_dump(mode="json")
    q.total_paise = totals(d)["total_paise"]


def _alternatives(it) -> list:
    return [o.model_copy(update={"variants": [v.model_copy(update={"photo_url": None}) for v in o.variants]}) for o in it.options]


def new_quote_data(db: Session, start: date | None) -> QuoteData:
    """A first draft: every catalog item with all its options and tiers copied in, the three tiers' names and
    premiums, the standard stage plan, and floor rates remembered from the owner's last quote."""
    cat = catalog.read(db)
    picks = []
    for it in cat.items:
        if it.addon:
            continue
        picks.append(Pick(item_id=it.id, group=it.group, item=it.name, per=it.per, addon=False, tiered=it.tiered,
                          standard_by_tier=it.standard, option=it.standard["1"], tier=1, alternatives=_alternatives(it)))
    rates: dict[str, int] = {}
    last = db.scalar(select(Quote).order_by(Quote.created_at.desc()).limit(1))
    if last is not None:
        for a in QuoteData.model_validate(last.data).areas:
            if a.rate_paise:
                rates[a.label] = a.rate_paise
    d = QuoteData(
        tier_names={str(t.level): t.name for t in cat.tiers},
        premiums={str(t.level): t.premium_per_sqft_paise for t in cat.tiers},
        extras=cat.tiers[0].extras if cat.tiers else [],
        picks=picks, start_date=start, rate_defaults=rates,
        payment=PaymentPlan(kind="stages", rows=[PayRow(label=l, when=w, percent=pc, amount_paise=0) for l, w, pc in DEFAULT_STAGES]),
    )
    return apply_tier(d, 1)


def addon_pick(db: Session, item_id: uuid.UUID) -> Pick:
    it = next((i for i in catalog.read(db).items if i.id == item_id), None)
    if it is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "item not found")
    p = Pick(item_id=it.id, group=it.group, item=it.name, per=it.per, addon=it.addon, tiered=it.tiered, standard_by_tier=it.standard,
             option=it.options[0].name, tier=1, alternatives=_alternatives(it))
    from app.services.quotes import _set_choice
    _set_choice(p, it.standard.get("1", it.options[0].name), 1)
    return p


@router.get("/projects/{project_id}/quotes", response_model=list[QuoteOut])
def list_quotes(project_id: uuid.UUID, db: Session = Depends(get_db), user: User = Depends(owner_or_customer)):
    get_project_for(db, user, project_id)
    q = select(Quote).where(Quote.project_id == project_id).order_by(Quote.version.desc())
    if user.role != Role.owner:
        q = q.where(Quote.status != QuoteStatus.draft)
    return [quote_out(x) for x in db.scalars(q)]


@router.post("/projects/{project_id}/quotes", response_model=QuoteOut, status_code=201)
def create_quote(project_id: uuid.UUID, body: QuoteCreate, db: Session = Depends(get_db), owner: User = Depends(require_owner)):
    """First quote: a fresh draft. Later: a copy of the latest version to revise, or — with use_customer_choices —
    the final quote made from the tier and options the customer chose."""
    p = get_project_for(db, owner, project_id)
    latest = db.scalar(select(Quote).where(Quote.project_id == project_id).order_by(Quote.version.desc()).limit(1))
    if latest is not None and latest.status == QuoteStatus.draft:
        raise HTTPException(status.HTTP_409_CONFLICT, "there is already a draft")
    if latest is not None and latest.status == QuoteStatus.accepted:
        raise HTTPException(status.HTTP_409_CONFLICT, "the quote is already accepted; use extra work for changes")
    if latest is None:
        d = new_quote_data(db, p.start_date)
    else:
        d = QuoteData.model_validate(latest.data)
        d.final = False
        if body.use_customer_choices:
            if latest.customer_tier is None and not latest.customer_choices:
                raise HTTPException(status.HTTP_409_CONFLICT, "the customer has not chosen yet")
            d = apply_tier(d, latest.customer_tier or d.tier_level)
            try:
                d = apply_choices(d, [Choice.model_validate(c) for c in latest.customer_choices or []])
            except ValueError as e:
                raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, str(e)) from None
            d.final = True
    q = Quote(project_id=project_id, version=(latest.version + 1) if latest else 1, created_by=owner.id)
    _store(q, d)
    db.add(q)
    db.flush()
    audit.record(db, owner, "create", "quote", q.id, after={"version": q.version, "final": d.final})
    db.commit()
    return quote_out(q)


@router.put("/quotes/{quote_id}", response_model=QuoteOut)
def save_quote(quote_id: uuid.UUID, body: QuoteData, db: Session = Depends(get_db), owner: User = Depends(require_owner)):
    q = _quote(db, owner, quote_id)
    _status(q, QuoteStatus.draft)
    _store(q, body)
    db.commit()
    return quote_out(q)


@router.post("/quotes/{quote_id}/tier/{level}", response_model=QuoteOut)
def set_tier(quote_id: uuid.UUID, level: int, db: Session = Depends(get_db), owner: User = Depends(require_owner)):
    if level not in (1, 2, 3):
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "tier must be 1, 2 or 3")
    q = _quote(db, owner, quote_id)
    _status(q, QuoteStatus.draft)
    _store(q, apply_tier(QuoteData.model_validate(q.data), level))
    db.commit()
    return quote_out(q)


@router.post("/quotes/{quote_id}/addons/{item_id}", response_model=QuoteOut)
def add_addon(quote_id: uuid.UUID, item_id: uuid.UUID, db: Session = Depends(get_db), owner: User = Depends(require_owner)):
    """Add a site extra (sump, borewell…) with its options copied in."""
    q = _quote(db, owner, quote_id)
    _status(q, QuoteStatus.draft)
    d = QuoteData.model_validate(q.data)
    p = addon_pick(db, item_id)
    if any(x.group == p.group and x.item == p.item for x in d.picks):
        raise HTTPException(status.HTTP_409_CONFLICT, "already added")
    d.picks.append(p)
    _store(q, d)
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
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "the quote total is zero: add the floors and rates")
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
    if not d.final:
        raise HTTPException(status.HTTP_409_CONFLICT, "the customer first chooses a tier; then the final quote is sent")
    _accept(db, q, d, user)
    db.commit()
    return quote_out(q)


def _accept(db: Session, q: Quote, d: QuoteData, user: User) -> None:
    """The quote becomes the contract price: contract value, payment stages and start date go on the project."""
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


@router.post("/quotes/{quote_id}/finalise", response_model=QuoteOut)
def finalise(quote_id: uuid.UUID, body: ChangesIn, db: Session = Depends(get_db), user: User = Depends(require_role(Role.customer))):
    """The customer settles the quote in one step: their tier and options (if any changed) go into a new final
    version, which is accepted at once. The owner is notified and prepares the agreement; no second round trip."""
    q = _quote(db, user, quote_id)
    _status(q, QuoteStatus.sent)
    d = QuoteData.model_validate(q.data)
    tier = body.tier_level or d.tier_level
    changed = tier != d.tier_level or bool(body.choices)
    if changed:
        try:
            base = d if (d.final and tier == d.tier_level) else apply_tier(d, tier)
            nd = apply_choices(base, body.choices)
        except ValueError as e:
            raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, str(e)) from None
    else:
        nd = d.model_copy(deep=True)
    nd.final = True
    now = datetime.now(UTC)
    if changed or not d.final:
        q.status = QuoteStatus.superseded
        new = Quote(project_id=q.project_id, version=q.version + 1, created_by=user.id, status=QuoteStatus.sent, sent_at=now)
        _store(new, nd)
        db.add(new)
        db.flush()
        new.customer_tier, new.customer_choices = body.tier_level, [c.model_dump() for c in body.choices] or None
        q = new
    q.customer_note = body.note.strip() or None
    q.status, q.decided_at, q.decided_by = QuoteStatus.accepted, now, user.id
    _accept(db, q, QuoteData.model_validate(q.data), user)
    audit.record(db, user, "update", "quote", q.id, after={"status": "accepted", "version": q.version, "finalised_by_customer": True,
                                                         "tier": tier, "choices": q.customer_choices, "note": q.customer_note})
    db.commit()
    return quote_out(q)


@router.post("/quotes/{quote_id}/changes", response_model=QuoteOut)
def ask_changes(quote_id: uuid.UUID, body: ChangesIn, db: Session = Depends(get_db), user: User = Depends(require_role(Role.customer))):
    q = _quote(db, user, quote_id)
    _status(q, QuoteStatus.sent)
    if not body.note.strip() and not body.choices and body.tier_level is None:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "choose a tier, change options or write a note")
    try:
        d = QuoteData.model_validate(q.data)
        apply_choices(apply_tier(d, body.tier_level or d.tier_level), body.choices)  # every choice must be on offer
    except ValueError as e:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, str(e)) from None
    q.customer_tier = body.tier_level
    q.status, q.decided_at, q.decided_by = QuoteStatus.changes_requested, datetime.now(UTC), user.id
    q.customer_note = body.note.strip() or None
    q.customer_choices = [c.model_dump() for c in body.choices] or None
    audit.record(db, user, "update", "quote", q.id, after={"status": "changes_requested", "tier": body.tier_level, "note": body.note, "choices": q.customer_choices})
    db.commit()
    return quote_out(q)
