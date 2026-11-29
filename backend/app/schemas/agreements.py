import uuid
from datetime import date, datetime

from pydantic import BaseModel, Field

from app.models import AgreementStatus
from app.schemas.core import ORM

# Starting terms, in plain words. The owner edits them per agreement; a lawyer should review them once.
DEFAULT_TERMS = [
    "The Contractor will build the house as per the approved plan and the specification in Schedule A.",
    "The contract value is as per Schedule B. It covers only what is listed in Schedules A and B.",
    "The Owner will pay as per the payment plan in Schedule C, by bank transfer, UPI or cheque. Every payment is recorded with a receipt.",
    "Any change the Owner asks for after signing is extra work. It is priced and approved by the Owner in writing (in the app) before it is done, and is added to the contract value.",
    "Where Schedule A says 'included up to' an amount, the Owner may choose a costlier item and pays only the difference.",
    "The timeline in Schedule D is tentative. It may change because of rain, material shortage, approvals, changes asked by the Owner, or late payments.",
    "Items in Schedule E are not part of the contract value. Water and electricity during construction are supplied by the Owner.",
    "The house is handed over after the final payment.",
    "Any dispute is subject to the courts at Chennai.",
]


class Party(BaseModel):
    name: str = Field(default="", max_length=120)
    relation: str = Field(default="", max_length=160)  # "S/o Ramasamy"
    age: int | None = Field(default=None, ge=18, le=120)
    address: str = Field(default="", max_length=400)


class Witness(BaseModel):
    name: str = Field(default="", max_length=120)
    address: str = Field(default="", max_length=300)


class AgreementDetails(BaseModel):
    agreement_date: date
    place: str = Field(default="Chennai", max_length=80)
    contractor: Party
    business_name: str = Field(default="Sai Constructions", max_length=120)
    owner: Party
    site_address: str = Field(default="", max_length=400)
    survey_no: str = Field(default="", max_length=120)  # S.No / plot no / patta details
    terms: list[str] = Field(default_factory=lambda: list(DEFAULT_TERMS))
    witnesses: list[Witness] = Field(default_factory=lambda: [Witness(), Witness()])


class AgreementOut(ORM):
    id: uuid.UUID
    project_id: uuid.UUID
    quote_id: uuid.UUID
    number: str
    status: AgreementStatus
    details: AgreementDetails
    fingerprint: str | None
    verify_code: str
    verify_url: str = ""
    pdf_url: str | None = None
    signatures: list = []
    ready_at: datetime | None
    signed_at: datetime | None
    created_at: datetime
