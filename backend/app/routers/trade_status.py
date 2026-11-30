"""Which work is going on at a site (civil, electrical, ...): not started / going on (at which step) / done. Set by the owner.
The first work started moves a signed project to "in progress", so the customer sees work has begun."""

import uuid
from datetime import UTC, datetime

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.auth.deps import current_user, require_owner
from app.db import get_db
from app.models import Project, ProjectStatus, Trade, TradeState, TradeStatus, User
from app.services import audit
from app.services.access import get_project_for
from app.services.work_steps import STEPS

router = APIRouter(tags=["progress"])
ORDER = [Trade.civil, Trade.plumbing, Trade.electrical, Trade.carpentry, Trade.painting]  # usual build order


class TradeStatusOut(BaseModel):
    trade: Trade
    state: TradeState
    step: str | None = None
    steps: list[str] = []
    changed_at: datetime | None


class TradeStateIn(BaseModel):
    state: TradeState | None = None
    step: str | None = None  # picking a step means the work is going on


def _board(db: Session, project_id: uuid.UUID) -> list[TradeStatusOut]:
    rows = {r.trade: r for r in db.scalars(select(TradeStatus).where(TradeStatus.project_id == project_id))}
    return [
        TradeStatusOut(trade=t, state=rows[t].state if t in rows else TradeState.not_started,
                       step=(rows[t].step or STEPS[t][0]) if t in rows and rows[t].state == TradeState.ongoing else None,
                       steps=STEPS[t], changed_at=rows[t].changed_at if t in rows else None)
        for t in ORDER
    ]


@router.get("/projects/{project_id}/trades", response_model=list[TradeStatusOut])
def get_board(project_id: uuid.UUID, db: Session = Depends(get_db), user: User = Depends(current_user)):
    get_project_for(db, user, project_id)  # owner, this project's customer, or its supervisors
    return _board(db, project_id)


@router.put("/projects/{project_id}/trades/{trade}", response_model=list[TradeStatusOut])
def set_state(project_id: uuid.UUID, trade: Trade, body: TradeStateIn, db: Session = Depends(get_db), owner: User = Depends(require_owner)):
    p = get_project_for(db, owner, project_id)
    if body.step is not None and body.step not in STEPS[trade]:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "unknown step")
    state = body.state or (TradeState.ongoing if body.step else None)
    if state is None:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "give a state or a step")
    step = None
    row = db.scalar(select(TradeStatus).where(TradeStatus.project_id == project_id, TradeStatus.trade == trade))
    if state == TradeState.ongoing:  # always say which step: the one picked, else keep the current one, else the first
        step = body.step or (row.step if row and row.step else STEPS[trade][0])
    before = audit.snapshot(row) if row else None
    if row is None:
        row = TradeStatus(project_id=project_id, trade=trade, changed_by=owner.id)
        db.add(row)
    if row.state != state or row.step != step or before is None:
        row.state, row.step, row.changed_by, row.changed_at = state, step, owner.id, datetime.now(UTC)
        db.flush()
        audit.record(db, owner, "update", "trade_status", row.id, before=before, after=audit.snapshot(row))
    if state != TradeState.not_started and p.status == ProjectStatus.contract_signed:
        before_p = audit.snapshot(p)
        p.status = ProjectStatus.in_progress
        audit.record(db, owner, "update", "project", p.id, before=before_p, after=audit.snapshot(p))
    db.commit()
    return _board(db, project_id)
