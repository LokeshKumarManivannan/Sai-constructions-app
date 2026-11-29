import uuid
from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel, Field, HttpUrl, field_validator

from app.models import QuoteStatus
from app.schemas.core import ORM

Per = Literal["sqft", "bathroom", "bedroom", "kitchen", "window", "floor", "fixed", "running_ft"]


def _url(v: str | None) -> str | None:
    v = (v or "").strip()
    if not v:
        return None
    if v.startswith("/catalog/") and " " not in v:
        return v  # the app's own drawing
    if not v.startswith(("http://", "https://")):
        v = "https://" + v
    HttpUrl(v)
    return v


# ---------- catalog ----------
class VariantIn(BaseModel):
    tier: int = Field(ge=1, le=3)
    brand: str = Field(default="", max_length=120)
    model: str = Field(default="", max_length=160)
    spec: str = Field(default="", max_length=600)
    price_paise: int = Field(default=0, ge=0)
    photo_file_id: uuid.UUID | None = None
    photo_link: str | None = None
    link: str | None = None

    _u = field_validator("photo_link", "link")(classmethod(lambda cls, v: _url(v)))


class VariantOut(VariantIn):
    photo_url: str | None = None


class OptionIn(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    variants: list[VariantIn] = Field(min_length=3, max_length=3)

    @field_validator("variants")
    @classmethod
    def _tiers(cls, v: list[VariantIn]) -> list[VariantIn]:
        if sorted(x.tier for x in v) != [1, 2, 3]:
            raise ValueError("each option needs tier 1, 2 and 3")
        return sorted(v, key=lambda x: x.tier)


class OptionOut(BaseModel):
    name: str
    variants: list[VariantOut]


class ItemIn(BaseModel):
    group: str = Field(min_length=1, max_length=80)
    name: str = Field(min_length=1, max_length=120)
    per: Per
    addon: bool = False
    tiered: bool = True  # False: same in every tier, the customer does not choose it (cement, steel…)
    note: str = Field(default="", max_length=600)
    standard: dict[str, str] = {}  # {"1": option name, …}; missing tiers use the first option
    options: list[OptionIn] = Field(min_length=1)

    @field_validator("options")
    @classmethod
    def _unique(cls, v: list[OptionIn]) -> list[OptionIn]:
        names = [o.name for o in v]
        if len(set(names)) != len(names):
            raise ValueError("option names must be different")
        return v


class ItemOut(BaseModel):
    id: uuid.UUID
    group: str
    name: str
    per: Per
    addon: bool
    tiered: bool = True
    note: str
    standard: dict[str, str]
    options: list[OptionOut]


class ExtraLine(BaseModel):
    """Not included / charged separately, optionally with a rate (e.g. "Extra 5A point", ₹800, "per point")."""

    name: str = Field(min_length=1, max_length=160)
    note: str = Field(default="", max_length=300)
    rate_paise: int | None = Field(default=None, ge=0)
    unit: str = Field(default="", max_length=30)


class TierIn(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    premium_per_sqft_paise: int = Field(default=0, ge=0)  # added to the project's floor rates (Tier 2 +₹400, Tier 3 +₹800)
    note: str = ""
    extras: list[ExtraLine] = []


class TierOut(ORM, TierIn):
    id: uuid.UUID
    level: int


class CatalogOut(BaseModel):
    tiers: list[TierOut]
    groups: list[str]
    items: list[ItemOut]


# ---------- quote content ----------
class Plan(BaseModel):
    plot_len_ft: float = Field(default=0, ge=0)
    plot_wid_ft: float = Field(default=0, ge=0)
    floors: int = Field(default=1, ge=1, le=6)  # 1 = ground only, 3 = G+2
    stilt: bool = False
    bedrooms: int = Field(default=0, ge=0, le=40)
    bathrooms: int = Field(default=0, ge=0, le=40)
    kitchens: int = Field(default=1, ge=0, le=10)
    windows: int = Field(default=0, ge=0, le=200)


class AreaLine(BaseModel):
    label: str = Field(min_length=1, max_length=60)
    len_ft: float = Field(default=0, ge=0)
    len_in: float = Field(default=0, ge=0, lt=12)
    wid_ft: float = Field(default=0, ge=0)
    wid_in: float = Field(default=0, ge=0, lt=12)
    sqft: int = Field(default=0, ge=0)
    rate_paise: int = Field(default=0, ge=0)  # this project's rate per sq.ft for this floor (Tier 1)


class Pick(BaseModel):
    """The choice for one catalog item, copied in full so the quote stands on its own."""

    item_id: uuid.UUID | None = None
    group: str
    item: str
    per: Per
    addon: bool = False
    tiered: bool = True
    standard_by_tier: dict[str, str] = {}  # {"1": option, "2": option, "3": option}
    qty: float = Field(default=1, ge=0)
    qty_manual: bool = False  # owner typed the quantity; otherwise it follows the plan
    option: str
    tier: int = Field(ge=1, le=3)
    brand: str = ""
    model: str = ""
    spec: str = ""
    price_paise: int = Field(default=0, ge=0)
    standard_option: str = ""
    standard_price_paise: int = Field(default=0, ge=0)  # the tier's standard choice: already in the sq.ft rate
    photo_file_id: uuid.UUID | None = None
    photo_link: str | None = None
    link: str | None = None
    photo_url: str | None = None  # output only
    alternatives: list[OptionOut] = []  # every option × tier, copied when sent, so the customer can choose


class FixedLine(BaseModel):
    label: str = Field(min_length=1, max_length=120)
    note: str = Field(default="", max_length=200)
    amount_paise: int = Field(ge=0)


class Phase(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    weeks: float = Field(gt=0, le=104)


class PayRow(BaseModel):
    label: str = Field(min_length=1, max_length=120)
    amount_paise: int = Field(ge=0)
    percent: float | None = Field(default=None, ge=0, le=100)
    when: str = Field(default="", max_length=120)
    due_date: date | None = None


class PaymentPlan(BaseModel):
    kind: Literal["stages", "biweekly", "monthly", "every_days", "custom"] = "stages"  # stages | biweekly | monthly (last two: older quotes)
    every_days: int | None = Field(default=None, ge=1, le=120)
    advance_percent: float | None = Field(default=None, ge=0, le=100)
    count: int | None = Field(default=None, ge=1, le=60)
    rows: list[PayRow] = []


class QuoteData(BaseModel):
    tier_level: int = Field(default=1, ge=1, le=3)  # the tier being shown / chosen by the customer
    tier_name: str = ""
    tier_names: dict[str, str] = {}
    premiums: dict[str, int] = {}  # {"1": 0, "2": 40000, "3": 80000} paise per sq.ft on top of the floor rates
    final: bool = False  # the finalised quote, made from the customer's choices; only this one can be accepted
    rate_defaults: dict[str, int] = {}  # floor label -> rate, from this owner's last quote
    rate_per_sqft_paise: int = Field(default=0, ge=0)  # older quotes: one rate for all floors
    plan: Plan = Plan()
    areas: list[AreaLine] = []
    picks: list[Pick] = []
    extras: list[ExtraLine] = []
    fixed: list[FixedLine] = []
    discount_paise: int = Field(default=0, ge=0)
    discount_note: str = Field(default="", max_length=200)
    start_date: date | None = None
    phases: list[Phase] = []
    payment: PaymentPlan = PaymentPlan()
    valid_days: int = Field(default=30, ge=1, le=365)
    notes: str = Field(default="", max_length=2000)


class QuoteCreate(BaseModel):
    use_customer_choices: bool = False  # make the final quote from what the customer chose in the app


class Choice(BaseModel):
    group: str
    item: str
    option: str
    tier: int = Field(ge=1, le=3)
    add: bool = True  # add-ons: False = the customer does not want it


class ChangesIn(BaseModel):
    """Customer sends their tier, their own choices and/or a note."""

    note: str = Field(default="", max_length=1000)
    tier_level: int | None = Field(default=None, ge=1, le=3)
    choices: list[Choice] = []


class QuoteOut(ORM):
    id: uuid.UUID
    project_id: uuid.UUID
    version: int
    status: QuoteStatus
    data: QuoteData
    total_paise: int
    built_up_sqft: int = 0
    area_paise: int = 0
    changes_paise: int = 0
    addons_paise: int = 0
    fixed_paise: int = 0
    payment_total_paise: int = 0
    sent_at: datetime | None
    decided_at: datetime | None
    customer_note: str | None
    customer_choices: list[Choice] | None = None
    customer_tier: int | None = None
    tier_totals: dict[str, int] = {}  # total for each tier with its standard choices (for comparing)
    created_at: datetime
