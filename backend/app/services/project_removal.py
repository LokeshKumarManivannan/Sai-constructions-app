"""Removing a project. Money records are never deleted (they back the income-tax filing), so a project
with any money in or out can only be archived: hidden from lists, still in the books and downloads.
A project with no money (made by mistake, or a quote that never went ahead) can be deleted."""

from sqlalchemy import delete, func, select, update
from sqlalchemy.orm import Session

from app.models import (
    ChangeOrder,
    CustomerPayment,
    Document,
    Expense,
    HandoverItem,
    HandoverSignoff,
    Invite,
    Milestone,
    ProgressUpdate,
    Project,
    ProjectCustomer,
    StoredFile,
    SupervisorAssignment,
    TradeStatus,
)


def money_count(db: Session, project_id) -> int:
    n = db.scalar(select(func.count()).select_from(CustomerPayment).where(CustomerPayment.project_id == project_id)) or 0
    n += db.scalar(select(func.count()).select_from(Expense).where(Expense.project_id == project_id)) or 0
    return n


def delete_project(db: Session, p: Project) -> None:
    """Caller has checked money_count == 0. Removes everything that hangs off the project."""
    pid = p.id
    for model in (ProgressUpdate, Document, HandoverItem, HandoverSignoff, ChangeOrder, Milestone, Invite,
                  ProjectCustomer, SupervisorAssignment, TradeStatus):
        db.execute(delete(model).where(model.project_id == pid))
    # Uploaded files stay in storage, unlinked from the project (bills may be referenced elsewhere).
    db.execute(update(StoredFile).where(StoredFile.project_id == pid).values(project_id=None))
    db.delete(p)
    db.flush()
