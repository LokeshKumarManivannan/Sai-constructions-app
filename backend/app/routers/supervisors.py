"""Owner manages supervisors: add, edit (name, phone, work role, ID proof), remove.

Removing never deletes: the user is deactivated (login stops, site assignments end) so every
payment and petty-cash entry they touched stays in the books with their name on it.
"""

import uuid

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.auth.deps import require_owner
from app.auth.phone import InvalidPhone, normalize_phone
from app.config import settings
from app.db import get_db
from app.models import Role, SupervisorAssignment, SupervisorProfile, User
from app.schemas.team import SupervisorIn, SupervisorOut, SupervisorUpdate, clean_id
from app.services import audit

router = APIRouter(tags=["supervisors"])


def _phone(raw: str) -> str:
    try:
        return normalize_phone(raw)
    except InvalidPhone:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "invalid phone number") from None


def _out(u: User, prof: SupervisorProfile | None) -> SupervisorOut:
    extra = {"work_role": prof.work_role, "id_type": prof.id_type, "id_number": prof.id_number} if prof else {}
    extra["login_link"] = f"{settings.app_base_url.rstrip('/')}/login"
    return SupervisorOut.model_validate(u).model_copy(update=extra)


def _get(db: Session, user_id: uuid.UUID) -> User:
    u = db.get(User, user_id)
    if u is None or u.role != Role.supervisor or not u.is_active:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "supervisor not found")
    return u


def _snap(u: User, prof: SupervisorProfile | None) -> dict:
    return audit.snapshot(u) | ({"profile": audit.snapshot(prof)} if prof else {})


@router.get("/supervisors", response_model=list[SupervisorOut])
def list_supervisors(db: Session = Depends(get_db), _: User = Depends(require_owner)):
    rows = db.execute(
        select(User, SupervisorProfile)
        .outerjoin(SupervisorProfile, SupervisorProfile.user_id == User.id)
        .where(User.role == Role.supervisor, User.is_active.is_(True))
        .order_by(User.full_name)
    ).all()
    return [_out(u, p) for u, p in rows]


@router.post("/supervisors", response_model=SupervisorOut, status_code=201)
def create_supervisor(body: SupervisorIn, db: Session = Depends(get_db), owner: User = Depends(require_owner)):
    phone = _phone(body.phone)
    u = db.scalar(select(User).where(User.phone == phone))
    if u is not None and not (u.role == Role.supervisor and not u.is_active):
        raise HTTPException(status.HTTP_409_CONFLICT, "a user with this phone already exists")
    if u is None:
        u = User(phone=phone, full_name=body.full_name, role=Role.supervisor)
        db.add(u)
        db.flush()
        action = "create"
    else:  # re-adding someone removed earlier: same person, history stays linked
        u.is_active, u.full_name = True, body.full_name
        action = "update"
    prof = db.get(SupervisorProfile, u.id) or SupervisorProfile(user_id=u.id)
    prof.work_role, prof.id_type, prof.id_number = body.work_role, body.id_type, body.id_number
    db.add(prof)
    db.flush()
    audit.record(db, owner, action, "user", u.id, after=_snap(u, prof))
    db.commit()
    return _out(u, prof)


@router.patch("/supervisors/{user_id}", response_model=SupervisorOut)
def update_supervisor(user_id: uuid.UUID, body: SupervisorUpdate, db: Session = Depends(get_db), owner: User = Depends(require_owner)):
    u = _get(db, user_id)
    prof = db.get(SupervisorProfile, u.id) or SupervisorProfile(user_id=u.id, work_role="other")
    before = _snap(u, prof if prof in db else None)
    sent = body.model_fields_set

    if "phone" in sent and body.phone is not None:
        phone = _phone(body.phone)
        if phone != u.phone:
            if db.scalar(select(User.id).where(User.phone == phone, User.id != u.id)) is not None:
                raise HTTPException(status.HTTP_409_CONFLICT, "a user with this phone already exists")
            u.phone = phone
    if "full_name" in sent and body.full_name is not None:
        u.full_name = body.full_name
    if "work_role" in sent and body.work_role is not None:
        prof.work_role = body.work_role
    if sent & {"id_type", "id_number"}:
        try:
            prof.id_type, prof.id_number = clean_id(
                body.id_type if "id_type" in sent else prof.id_type,
                body.id_number if "id_number" in sent else prof.id_number,
            )
        except ValueError as e:
            raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, str(e)) from None

    db.add(prof)
    db.flush()
    audit.record(db, owner, "update", "user", u.id, before=before, after=_snap(u, prof))
    db.commit()
    return _out(u, prof)


@router.delete("/supervisors/{user_id}", status_code=204)
def remove_supervisor(user_id: uuid.UUID, db: Session = Depends(get_db), owner: User = Depends(require_owner)):
    u = _get(db, user_id)
    before = audit.snapshot(u)
    u.is_active = False
    db.execute(update(SupervisorAssignment).where(SupervisorAssignment.user_id == u.id).values(active=False))
    audit.record(db, owner, "update", "user", u.id, before=before, after=audit.snapshot(u))
    db.commit()
