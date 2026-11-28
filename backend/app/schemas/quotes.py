import uuid
from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel, Field, HttpUrl, field_validator

from app.models import QuoteStatus
from app.schemas.core import ORM


# ---------- tier content ----------
class TierItem(BaseModel):
    name: str = Field(min_length=1, max_length=120)  # e.g. "Cement for RCC"
    spec: str = Field(default="", max_length=600)  # what exactly: size, grade, count
    brand: str = Field(default="", max_length=120)
    allowance_paise: int | None = Field(default=None, ge=0)  # price included per unit; more costly choice = extra work
    link: str | None = Field(default=None, max_length=500)
    photo_file_id: uuid.UUID | None = None
    photo_url: str | None = None  # filled on output only

    @field_validator("link")
    @classmethod
    def _link(cls, v: str | None) -> str | None:
        v = (v or "").strip()
        if not v:
            return None
        if not v.startswith(("http://", "https://")):
            v = "https://" + v
        HttpUrl(v)
        return v


class TierSection(BaseModel):
    title: str = Field(min_length=1, max_length=80)
    items: list[TierItem] = []


class ExtraLine(BaseModel):
    """Not included / charged separately, optionally with a rate (e.g. "Extra 5A point", ₹800, "per point")."""

    name: str = Field(min_length=1, max_length=120)
    note: str = Field(default="", max_length=300)
    rate_paise: int | None = Field(default=None, ge=0)
    unit: str = Field(default="", max_length=30)


class TierIn(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    rate_per_sqft_paise: int = Field(ge=0)
    note: str = ""
    sections: list[TierSection] = []
    extras: list[ExtraLine] = []


class TierOut(ORM, TierIn):
    id: uuid.UUID
    seq: int
    updated_at: datetime


# ---------- quote content ----------
class AreaLine(BaseModel):
    label: str = Field(min_length=1, max_length=60)  # "Ground floor"
    len_ft: float = Field(default=0, ge=0)
    len_in: float = Field(default=0, ge=0, lt=12)
    wid_ft: float = Field(default=0, ge=0)
    wid_in: float = Field(default=0, ge=0, lt=12)
    sqft: int = Field(default=0, ge=0)  # computed from the sizes when they are given


class FixedLine(BaseModel):
    label: str = Field(min_length=1, max_length=120)  # "RCC sump 12000 L"
    note: str = Field(default="", max_length=200)
    amount_paise: int = Field(ge=0)


class Phase(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    weeks: float = Field(gt=0, le=104)


class PayRow(BaseModel):
    label: str = Field(min_length=1, max_length=120)
    amount_paise: int = Field(ge=0)
    percent: float | None = Field(default=None, ge=0, le=100)  # stage plans: share of the total
    when: str = Field(default="", max_length=120)  # "When foundation is done" (stage-wise)
    due_date: date | None = None  # fixed date (time-based plans)


class PaymentPlan(BaseModel):
    kind: Literal["stages", "every_days", "custom"] = "stages"
    every_days: int | None = Field(default=None, ge=1, le=120)
    advance_percent: float | None = Field(default=None, ge=0, le=100)
    count: int | None = Field(default=None, ge=1, le=60)  # number of instalments after the advance
    rows: list[PayRow] = []


class QuoteData(BaseModel):
    tier_id: uuid.UUID | None = None
    tier_name: str = ""
    rate_per_sqft_paise: int = Field(default=0, ge=0)
    sections: list[TierSection] = []  # snapshot of the tier, editable for this customer
    extras: list[ExtraLine] = []
    areas: list[AreaLine] = []
    fixed: list[FixedLine] = []
    discount_paise: int = Field(default=0, ge=0)
    discount_note: str = Field(default="", max_length=200)
    start_date: date | None = None
    phases: list[Phase] = []
    payment: PaymentPlan = PaymentPlan()
    valid_days: int = Field(default=30, ge=1, le=365)
    notes: str = Field(default="", max_length=2000)


class QuoteCreate(BaseModel):
    tier_id: uuid.UUID | None = None  # None = copy the latest version


class ChangesIn(BaseModel):
    note: str = Field(min_length=1, max_length=1000)


class QuoteOut(ORM):
    id: uuid.UUID
    project_id: uuid.UUID
    version: int
    status: QuoteStatus
    data: QuoteData
    total_paise: int
    built_up_sqft: int = 0
    area_paise: int = 0
    fixed_paise: int = 0
    payment_total_paise: int = 0
    sent_at: datetime | None
    decided_at: datetime | None
    customer_note: str | None
    created_at: datetime
