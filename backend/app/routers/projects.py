import uuid
from datetime import UTC, datetime

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.auth.deps import current_user, require_owner
from app.db import get_db
from app.models import Agreement, AgreementStatus, ChangeOrder, CustomerPayment, Expense, PaymentStatus, ProgressUpdate, Customer, Milestone, MilestoneStatus, Project, Role, User
from app.routers.customers import phone_or_none
from app.schemas import ProjectIn, ProjectOut, ProjectSiteOut, ProjectUpdate, ProjectWithCustomerIn
from app.services import audit
from sqlalchemy.dialects.postgresql import distinct_on

from app.services import project_removal
from app.services.change_orders import COUNTED
from app.services.files import signed_url
from app.services.bank import ensure_site_codes
from app.services.access import get_project_for, supervisor_trades, visible_projects_query

router = APIRouter(prefix="/projects", tags=["projects"])


def _out(db: Session, user: User, p: Project) -> ProjectOut | ProjectSiteOut:
    if user.role == Role.supervisor:
        return ProjectSiteOut(
            id=p.id,
            name=p.name,
            site_address=p.site_address,
            google_maps_url=p.google_maps_url,
            status=p.status,
            my_trades=supervisor_trades(db, user, p.id),
        )
    return _out_many(db, user, [p])[0]


@router.get("", response_model=list[ProjectOut] | list[ProjectSiteOut])
def list_projects(
    customer_id: uuid.UUID | None = None,
    archived: bool = False,  # owner: list archived projects instead
    db: Session = Depends(get_db),
    user: User = Depends(current_user),
):
    stmt = visible_projects_query(user).order_by(Project.created_at.desc())
    if user.role == Role.owner:
        stmt = stmt.where(Project.archived_at.is_not(None) if archived else Project.archived_at.is_(None))
    if customer_id is not None:
        stmt = stmt.where(Project.customer_id == customer_id)
    projects = list(db.scalars(stmt).all())
    if user.role == Role.supervisor:
        return [_out(db, user, p) for p in projects]
    return _out_many(db, user, projects)


def _out_many(db: Session, user: User, projects: list[Project]) -> list[ProjectOut]:
    """Same as _out for a list, in 4 queries instead of 4 per project (each query is a network round trip)."""
    ids = [p.id for p in projects]
    if not ids:
        return []
    names = dict(db.execute(select(Customer.id, Customer.name).where(Customer.id.in_({p.customer_id for p in projects}))).all())
    counts = {
        pid: (total, done)
        for pid, total, done in db.execute(
            select(
                Milestone.project_id,
                func.count(Milestone.id),
                func.count(Milestone.id).filter(Milestone.status != MilestoneStatus.pending),
            )
            .where(Milestone.project_id.in_(ids))
            .group_by(Milestone.project_id)
        ).all()
    }
    received = dict(db.execute(
        select(CustomerPayment.project_id, func.sum(CustomerPayment.amount_paise))
        .where(CustomerPayment.project_id.in_(ids), CustomerPayment.status == PaymentStatus.confirmed)
        .group_by(CustomerPayment.project_id)
    ).all())
    extras = dict(db.execute(
        select(ChangeOrder.project_id, func.sum(ChangeOrder.amount_paise))
        .where(ChangeOrder.project_id.in_(ids), ChangeOrder.status.in_(COUNTED))
        .group_by(ChangeOrder.project_id)
    ).all())
    covers: dict = {}
    for u in db.scalars(
        select(ProgressUpdate)
        .where(ProgressUpdate.project_id.in_(ids), func.jsonb_array_length(ProgressUpdate.photo_file_ids) > 0)
        .order_by(ProgressUpdate.project_id, ProgressUpdate.created_at.desc())
        .ext(distinct_on(ProgressUpdate.project_id))
    ):
        covers[u.project_id] = signed_url(uuid.UUID(str(u.photo_file_ids[0])))
    with_money: set = set()
    if user.role == Role.owner:
        with_money = set(db.scalars(select(CustomerPayment.project_id).where(CustomerPayment.project_id.in_(ids)).distinct()))
        with_money |= set(db.scalars(select(Expense.project_id).where(Expense.project_id.in_(ids)).distinct()))
        with_money |= set(db.scalars(select(Agreement.project_id).where(Agreement.project_id.in_(ids), Agreement.status == AgreementStatus.signed)))
    out = []
    for p in projects:
        total, done = counts.get(p.id, (0, 0))
        update = {
            "customer_name": names.get(p.customer_id, ""),
            "milestones_total": total,
            "milestones_done": done,
            "cover_url": covers.get(p.id),
            "received_paise": int(received.get(p.id) or 0),
            "total_due_paise": p.contract_value_paise + int(extras.get(p.id) or 0),
        }
        if user.role == Role.owner:
            update["has_money"] = p.id in with_money
        out.append(ProjectOut.model_validate(p).model_copy(update=update))
    return out


@router.post("", response_model=ProjectOut, status_code=201)
def create_project(body: ProjectIn, db: Session = Depends(get_db), user: User = Depends(require_owner)):
    if db.get(Customer, body.customer_id) is None:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "customer not found")
    p = Project(**body.model_dump(), created_by=user.id)
    db.add(p)
    db.flush()
    ensure_site_codes(db)
    audit.record(db, user, "create", "project", p.id, after=audit.snapshot(p))
    db.commit()
    return _out(db, user, p)


@router.post("/with-customer", response_model=ProjectOut, status_code=201)
def create_project_with_customer(
    body: ProjectWithCustomerIn, db: Session = Depends(get_db), user: User = Depends(require_owner)
):
    """Create the customer and the project together (one transaction), or attach to an existing customer."""
    if (body.customer is None) == (body.customer_id is None):
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "give either new customer details or an existing customer")
    if body.customer_id is not None:
        customer = db.get(Customer, body.customer_id)
        if customer is None:
            raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "customer not found")
    else:
        data = body.customer.model_dump()
        data["phone"] = phone_or_none(body.customer.phone)
        data["alt_phone"] = phone_or_none(body.customer.alt_phone)
        if data["phone"] is None:
            raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "customer phone is required")
        customer = Customer(**data, created_by=user.id)
        db.add(customer)
        db.flush()
        audit.record(db, user, "create", "customer", customer.id, after=audit.snapshot(customer))
    p = Project(customer_id=customer.id, **body.project.model_dump(), created_by=user.id)
    db.add(p)
    db.flush()
    ensure_site_codes(db)
    audit.record(db, user, "create", "project", p.id, after=audit.snapshot(p))
    db.commit()
    return _out(db, user, p)


@router.get("/{project_id}", response_model=ProjectOut | ProjectSiteOut)
def get_project(project_id: uuid.UUID, db: Session = Depends(get_db), user: User = Depends(current_user)):
    return _out(db, user, get_project_for(db, user, project_id))


@router.patch("/{project_id}", response_model=ProjectOut)
def update_project(
    project_id: uuid.UUID, body: ProjectUpdate, db: Session = Depends(get_db), user: User = Depends(require_owner)
):
    p = get_project_for(db, user, project_id)
    before = audit.snapshot(p)
    if body.site_code is not None:
        body.site_code = body.site_code.upper()
        taken = db.scalar(select(Project.id).where(Project.site_code == body.site_code, Project.id != p.id))
        if taken:
            raise HTTPException(status.HTTP_409_CONFLICT, f"site code {body.site_code} is already used by another project")
    for field, value in body.model_dump(exclude_unset=True).items():
        if value is None and field in ("name", "status", "contract_value_paise", "site_address", "site_code"):
            continue  # required columns: ignore explicit nulls
        setattr(p, field, value)
    audit.record(db, user, "update", "project", p.id, before=before, after=audit.snapshot(p))
    db.commit()
    return _out(db, user, p)


@router.post("/{project_id}/archive", response_model=ProjectOut)
def archive_project(project_id: uuid.UUID, db: Session = Depends(get_db), user: User = Depends(require_owner)):
    p = get_project_for(db, user, project_id)
    if p.archived_at is None:
        before = audit.snapshot(p)
        p.archived_at = datetime.now(UTC)
        audit.record(db, user, "archive", "project", p.id, before=before, after=audit.snapshot(p))
        db.commit()
    return _out(db, user, p)


@router.post("/{project_id}/unarchive", response_model=ProjectOut)
def unarchive_project(project_id: uuid.UUID, db: Session = Depends(get_db), user: User = Depends(require_owner)):
    p = get_project_for(db, user, project_id)
    if p.archived_at is not None:
        before = audit.snapshot(p)
        p.archived_at = None
        audit.record(db, user, "unarchive", "project", p.id, before=before, after=audit.snapshot(p))
        db.commit()
    return _out(db, user, p)


@router.delete("/{project_id}", status_code=204)
def delete_project(project_id: uuid.UUID, db: Session = Depends(get_db), user: User = Depends(require_owner)):
    p = get_project_for(db, user, project_id)
    if project_removal.money_count(db, p.id):
        raise HTTPException(status.HTTP_409_CONFLICT, "This project has money recorded, so it is kept for the books. Archive it instead.")
    audit.record(db, user, "delete", "project", p.id, before=audit.snapshot(p))
    project_removal.delete_project(db, p)
    db.commit()
