"""Quote maths and output. All money in paise; totals are always worked out here, never trusted from the app.

Total = built-up sq.ft × tier rate
      + Σ (chosen price − tier's standard price) × qty   for items in the rate (upgrades; can be negative)
      + Σ price × qty                                    for add-ons
      + other fixed items − discount"""

import math

from app.models import Quote
from app.schemas.quotes import AreaLine, Choice, QuoteData, QuoteOut
from app.services.catalog import photo_url


def area_sqft(a: AreaLine) -> int:
    """53'0" × 17'6" -> 928 (rounded half up, the way it is written in the agreement)."""
    if a.len_ft or a.len_in or a.wid_ft or a.wid_in:
        return math.floor((a.len_ft + a.len_in / 12) * (a.wid_ft + a.wid_in / 12) + 0.5)
    return a.sqft


def default_qty(per: str, d: QuoteData) -> float:
    pl = d.plan
    return {
        "sqft": sum(a.sqft for a in d.areas),
        "bathroom": pl.bathrooms,
        "bedroom": pl.bedrooms,
        "kitchen": pl.kitchens,
        "window": pl.windows,
        "floor": pl.floors,
        "fixed": 1,
        "running_ft": max(round(2 * (pl.plot_len_ft + pl.plot_wid_ft)) - 12, 0) if pl.plot_len_ft and pl.plot_wid_ft else 0,  # less a 12 ft gate
    }[per]


def normalise(d: QuoteData) -> QuoteData:
    for a in d.areas:
        a.sqft = area_sqft(a)
    for p in d.picks:
        p.photo_url = None
        if p.per == "sqft" or not p.qty_manual:
            p.qty = default_qty(p.per, d)  # quantities follow the plan unless typed in
    return d


def pick_amount(p) -> int:
    return round((p.price_paise if p.addon else p.price_paise - p.standard_price_paise) * p.qty)


def totals(d: QuoteData) -> dict:
    sqft = sum(a.sqft for a in d.areas)
    area = sqft * d.rate_per_sqft_paise
    changes = sum(pick_amount(p) for p in d.picks if not p.addon)
    addons = sum(pick_amount(p) for p in d.picks if p.addon)
    fixed = sum(f.amount_paise for f in d.fixed)
    return {
        "built_up_sqft": sqft,
        "area_paise": area,
        "changes_paise": changes,
        "addons_paise": addons,
        "fixed_paise": fixed,
        "total_paise": max(area + changes + addons + fixed - d.discount_paise, 0),
        "payment_total_paise": sum(r.amount_paise for r in d.payment.rows),
    }


def apply_choices(d: QuoteData, choices: list[Choice]) -> QuoteData:
    """Put the customer's choices into the quote, priced only from the alternatives copied when it was sent.
    Raises ValueError for a choice that is not on offer."""
    picks = list(d.picks)
    for c in choices:
        idx = next((i for i, p in enumerate(picks) if p.group == c.group and p.item == c.item), None)
        if idx is None:
            raise ValueError(f"{c.item} is not in this quote")
        p = picks[idx]
        if p.addon and not c.add:
            picks.pop(idx)
            continue
        opt = next((o for o in p.alternatives if o.name == c.option), None)
        if opt is None or len(opt.variants) < c.tier:
            raise ValueError(f"{c.item}: {c.option} tier {c.tier} is not on offer")
        v = opt.variants[c.tier - 1]
        picks[idx] = p.model_copy(update={"option": c.option, "tier": c.tier, "brand": v.brand, "model": v.model, "spec": v.spec,
                                          "price_paise": v.price_paise, "photo_file_id": v.photo_file_id, "photo_link": v.photo_link, "link": v.link})
    return d.model_copy(update={"picks": picks})


def quote_out(q: Quote) -> QuoteOut:
    d = QuoteData.model_validate(q.data)
    for p in d.picks:
        p.photo_url = photo_url(p.photo_file_id, p.photo_link)
        for o in p.alternatives:
            for v in o.variants:
                v.photo_url = photo_url(v.photo_file_id, v.photo_link)
    return QuoteOut.model_validate(q).model_copy(update={"data": d, **totals(d)})
