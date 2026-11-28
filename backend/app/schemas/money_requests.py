import uuid
from datetime import date, datetime

from pydantic import BaseModel, Field

from app.models import MoneyRequestStatus, OutMode
from app.schemas.core import ORM


class MoneyRequestIn(BaseModel):
    project_id: uuid.UUID
    amount_paise: int = Field(gt=0)
    reason: str = Field(min_length=1, max_length=500)


class GiveIn(BaseModel):
    """Owner hands over the money. Amount defaults to what was asked; giving less is allowed."""

    mode: OutMode
    amount_paise: int | None = Field(default=None, gt=0)
    paid_on: date | None = None
    bank_txn_id: str | None = Field(default=None, max_length=120)


class DeclineIn(BaseModel):
    note: str | None = Field(default=None, max_length=500)


class MoneyRequestOut(ORM):
    id: uuid.UUID
    supervisor_id: uuid.UUID
    supervisor_name: str = ""
    supervisor_phone: str = ""
    project_id: uuid.UUID
    project_name: str = ""
    amount_paise: int
    given_paise: int | None = None
    reason: str
    status: MoneyRequestStatus
    decline_note: str | None
    decided_at: datetime | None
    expense_id: uuid.UUID | None
    created_at: datetime
