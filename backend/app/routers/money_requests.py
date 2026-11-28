"""Supervisor asks for petty cash; owner gives it (recording the advance in the same step) or declines."""

import uuid
from datetime import UTC, date, datetime

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.auth.deps import require_owner, require_role
from app.db import get_db
from app.models import Expense, ExpenseCategory, MoneyRequest, MoneyRequestStatus, Project, Role, User
from app.routers.books import ensure_supervisor_payee
from app.schemas.money_requests import DeclineIn, GiveIn, MoneyRequestIn, MoneyRequestOut
from app.services import audit
from app.services.access import get_project_for

router = APIRouter(tags=["money-requests"])
require_supervisor = require_role(Role.supervisor)


def _out(db: Session, rows: list[MoneyRequest]) -> list[MoneyRequestOut]:
    users = {u.id: u for u in db.scalars(select(User).where(User.id.in_({r.supervisor_id for r in rows})))} if rows else {}
    names = dict(db.execute(select(Project.id, Project.name).where(Project.id.in_({r.project_id for r in rows}))).all()) if rows else {}
    given = dict(db.execute(select(Expense.id, Expense.amount_paise).where(Expense.id.in_({r.expense_id for r in rows if r.expense_id}))).all())
    return [
        MoneyRequestOut.model_validate(r).model_copy(update={
            "supervisor_name": users[r.supervisor_id].full_name,
            "supervisor_phone": users[r.supervisor_id].phone,
            "project_name": names.get(r.project_id, ""),
            "given_paise": given.get(r.expense_id),
        })
        for r in rows
    ]


def _pending(db: Session, request_id: uuid.UUID) -> MoneyRequest:
    r = db.get(MoneyRequest, request_id)
    if r is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "request not found")
    if r.status != MoneyRequestStatus.pending:
        raise HTTPException(status.HTTP_409_CONFLICT, f"request is already {r.status.value}")
    return r


# ---------- supervisor ----------
@router.post("/money-requests", response_model=MoneyRequestOut, status_code=201)
def ask(body: MoneyRequestIn, db: Session = Depends(get_db), user: User = Depends(require_supervisor)):
    get_project_for(db, user, body.project_id)  # only a site they are on
    r = MoneyRequest(supervisor_id=user.id, **body.model_dump())
    db.add(r)
    db.flush()
    audit.record(db, user, "create", "money_request", r.id, after=audit.snapshot(r))
    db.commit()
    return _out(db, [r])[0]


@router.get("/me/money-requests", response_model=list[MoneyRequestOut])
def my_requests(db: Session = Depends(get_db), user: User = Depends(require_supervisor)):
    rows = list(db.scalars(select(MoneyRequest).where(MoneyRequest.supervisor_id == user.id).order_by(MoneyRequest.created_at.desc()).limit(30)))
    return _out(db, rows)


@router.post("/money-requests/{request_id}/cancel", response_model=MoneyRequestOut)
def cancel(request_id: uuid.UUID, db: Session = Depends(get_db), user: User = Depends(require_supervisor)):
    r = _pending(db, request_id)
    if r.supervisor_id != user.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "request not found")
    before = audit.snapshot(r)
    r.status, r.decided_at = MoneyRequestStatus.cancelled, datetime.now(UTC)
    audit.record(db, user, "update", "money_request", r.id, before=before, after=audit.snapshot(r))
    db.commit()
    return _out(db, [r])[0]


# ---------- owner ----------
@router.get("/money-requests", response_model=list[MoneyRequestOut])
def list_requests(pending_only: bool = True, db: Session = Depends(get_db), _: User = Depends(require_owner)):
    q = select(MoneyRequest).order_by(MoneyRequest.created_at.desc())
    q = q.where(MoneyRequest.status == MoneyRequestStatus.pending) if pending_only else q.limit(50)
    return _out(db, list(db.scalars(q)))


@router.post("/money-requests/{request_id}/give", response_model=MoneyRequestOut)
def give(request_id: uuid.UUID, body: GiveIn, db: Session = Depends(get_db), owner: User = Depends(require_owner)):
    r = _pending(db, request_id)
    sup = db.get(User, r.supervisor_id)
    if not sup.is_active:
        raise HTTPException(status.HTTP_409_CONFLICT, "this supervisor has been removed")
    payee = ensure_supervisor_payee(db, sup)
    e = Expense(
        payee_id=payee.id,
        project_id=r.project_id,
        category=ExpenseCategory.advance,
        amount_paise=body.amount_paise or r.amount_paise,
        mode=body.mode,
        paid_on=body.paid_on or date.today(),
        bank_txn_id=body.bank_txn_id,
        reason=r.reason,
        created_by=owner.id,
    )
    db.add(e)
    db.flush()
    before = audit.snapshot(r)
    r.status, r.decided_by, r.decided_at, r.expense_id = MoneyRequestStatus.given, owner.id, datetime.now(UTC), e.id
    audit.record(db, owner, "create", "expense", e.id, after=audit.snapshot(e))
    audit.record(db, owner, "update", "money_request", r.id, before=before, after=audit.snapshot(r))
    db.commit()
    return _out(db, [r])[0]


@router.post("/money-requests/{request_id}/decline", response_model=MoneyRequestOut)
def decline(request_id: uuid.UUID, body: DeclineIn, db: Session = Depends(get_db), owner: User = Depends(require_owner)):
    r = _pending(db, request_id)
    before = audit.snapshot(r)
    r.status, r.decided_by, r.decided_at, r.decline_note = MoneyRequestStatus.declined, owner.id, datetime.now(UTC), body.note
    audit.record(db, owner, "update", "money_request", r.id, before=before, after=audit.snapshot(r))
    db.commit()
    return _out(db, [r])[0]
