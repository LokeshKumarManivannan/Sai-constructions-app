"""Removing a project. Money records are never deleted (they back the income-tax filing), so a project
with any money in or out can only be archived: hidden from lists, still in the books and downloads.
A project with no money (made by mistake, or a quote that never went ahead) can be deleted."""

from sqlalchemy import delete, func, select, update
from sqlalchemy.orm import Session

from app.models import (
    Agreement,
    AgreementStatus,
    ChangeOrder,
    CustomerPayment,
    Document,
    Expense,
    HandoverItem,
    HandoverSignoff,
    Invite,
    Milestone,
    MoneyRequest,
    Payee,
    ProgressUpdate,
    Quote,
    Project,
    ProjectCustomer,
    StoredFile,
    SupervisorAssignment,
    TradeStatus,
)


def money_count(db: Session, project_id) -> int:
    """Money in or out, or a signed agreement: any of these means the project stays (archive instead)."""
    n = db.scalar(select(func.count()).select_from(CustomerPayment).where(CustomerPayment.project_id == project_id)) or 0
    n += db.scalar(select(func.count()).select_from(Expense).where(Expense.project_id == project_id)) or 0
    n += db.scalar(select(func.count()).select_from(Agreement).where(Agreement.project_id == project_id, Agreement.status == AgreementStatus.signed)) or 0
    return n


def delete_project(db: Session, p: Project) -> None:
    """Caller has checked money_count == 0. Removes everything that hangs off the project."""
    pid = p.id
    for model in (ProgressUpdate, Document, HandoverItem, HandoverSignoff, ChangeOrder, Milestone, Invite,
                  ProjectCustomer, SupervisorAssignment, TradeStatus, Agreement, Quote, MoneyRequest):
        db.execute(delete(model).where(model.project_id == pid))
    # Uploaded files stay in storage, unlinked from the project (bills may be referenced elsewhere).
    db.execute(update(StoredFile).where(StoredFile.project_id == pid).values(project_id=None))
    db.execute(update(Payee).where(Payee.default_project_id == pid).values(default_project_id=None))
    db.delete(p)
    db.flush()
