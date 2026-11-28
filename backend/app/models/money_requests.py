import enum
import uuid
from datetime import datetime

from sqlalchemy import BigInteger, DateTime, Enum, ForeignKey, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.db import Base
from app.models.common import created_at_col, uuid_pk


class MoneyRequestStatus(str, enum.Enum):
    pending = "pending"
    given = "given"  # owner gave the money; expense_id is the petty-cash advance it created
    declined = "declined"
    cancelled = "cancelled"  # supervisor withdrew it


class MoneyRequest(Base):
    """A supervisor asks the owner for petty cash for a site. Giving it records the advance in one step."""

    __tablename__ = "money_requests"

    id: Mapped[uuid.UUID] = uuid_pk()
    supervisor_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id"), index=True)
    project_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("projects.id"), index=True)
    amount_paise: Mapped[int] = mapped_column(BigInteger)
    reason: Mapped[str] = mapped_column(Text)
    status: Mapped[MoneyRequestStatus] = mapped_column(
        Enum(MoneyRequestStatus, name="money_request_status"), default=MoneyRequestStatus.pending, index=True
    )
    decided_by: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("users.id"))
    decided_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    decline_note: Mapped[str | None] = mapped_column(Text)
    expense_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("expenses.id"))
    created_at: Mapped[datetime] = created_at_col()
