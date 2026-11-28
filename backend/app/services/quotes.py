"""Quote maths and output. All money in paise; totals are always worked out here, never trusted from the app."""

import math
import uuid

from app.models import Quote
from app.schemas.quotes import AreaLine, QuoteData, QuoteOut, TierSection
from app.services.files import signed_url


def area_sqft(a: AreaLine) -> int:
    """53'0" × 17'6" -> 928 (rounded half up, the way it is written in the agreement)."""
    if a.len_ft or a.len_in or a.wid_ft or a.wid_in:
        return math.floor((a.len_ft + a.len_in / 12) * (a.wid_ft + a.wid_in / 12) + 0.5)
    return a.sqft


def normalise(d: QuoteData) -> QuoteData:
    for a in d.areas:
        a.sqft = area_sqft(a)
    return d


def totals(d: QuoteData) -> dict:
    sqft = sum(a.sqft for a in d.areas)
    area = sqft * d.rate_per_sqft_paise
    fixed = sum(f.amount_paise for f in d.fixed)
    return {
        "built_up_sqft": sqft,
        "area_paise": area,
        "fixed_paise": fixed,
        "total_paise": max(area + fixed - d.discount_paise, 0),
        "payment_total_paise": sum(r.amount_paise for r in d.payment.rows),
    }


def with_photo_urls(sections: list[TierSection]) -> list[TierSection]:
    for s in sections:
        for i in s.items:
            i.photo_url = signed_url(i.photo_file_id) if i.photo_file_id else None
    return sections


def strip_urls(raw: list[dict]) -> list[dict]:
    for s in raw:
        for i in s.get("items", []):
            i.pop("photo_url", None)
    return raw


def photo_ids(sections: list[TierSection]) -> set[uuid.UUID]:
    return {i.photo_file_id for s in sections for i in s.items if i.photo_file_id}


def quote_out(q: Quote) -> QuoteOut:
    d = QuoteData.model_validate(q.data)
    with_photo_urls(d.sections)
    return QuoteOut.model_validate(q).model_copy(update={"data": d, **totals(d)})
