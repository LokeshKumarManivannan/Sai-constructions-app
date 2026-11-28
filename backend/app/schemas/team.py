import re
from typing import Literal

from pydantic import BaseModel, Field, model_validator

from app.schemas.core import UserOut

WorkRole = Literal["mason", "electrician", "plumber", "carpenter", "painter", "architect", "engineer", "other"]
IdType = Literal["aadhaar", "pan", "licence", "other"]

_PAN = re.compile(r"^[A-Z]{5}[0-9]{4}[A-Z]$")


def clean_id(id_type: str | None, id_number: str | None) -> tuple[str | None, str | None]:
    """Normalise an ID proof; both empty means none. Raises ValueError with a plain message."""
    num = re.sub(r"[\s-]", "", id_number or "").upper()
    if not num:
        return None, None
    if id_type is None:
        raise ValueError("pick the ID type")
    if id_type == "aadhaar" and not re.fullmatch(r"\d{12}", num):
        raise ValueError("Aadhaar number must be 12 digits")
    if id_type == "pan" and not _PAN.fullmatch(num):
        raise ValueError("PAN must look like ABCDE1234F")
    if len(num) > 40:
        raise ValueError("ID number is too long")
    return id_type, num


class SupervisorIn(BaseModel):
    phone: str
    full_name: str = Field(min_length=1, max_length=120)
    work_role: WorkRole = "other"
    id_type: IdType | None = None
    id_number: str | None = None

    @model_validator(mode="after")
    def _id(self):
        self.id_type, self.id_number = clean_id(self.id_type, self.id_number)
        return self


class SupervisorUpdate(BaseModel):
    """Only the fields sent are changed. Send id_number "" to clear the ID."""

    phone: str | None = None
    full_name: str | None = Field(default=None, min_length=1, max_length=120)
    work_role: WorkRole | None = None
    id_type: IdType | None = None
    id_number: str | None = None


class SupervisorOut(UserOut):
    work_role: WorkRole = "other"
    id_type: IdType | None = None
    id_number: str | None = None
    login_link: str = ""  # sent to the supervisor in the invite text
