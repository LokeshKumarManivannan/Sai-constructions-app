"""Quote maths and output. All money in paise; totals are always worked out here, never trusted from the app.

For a tier L:
  Total = Σ floor sq.ft × (floor rate + tier L premium)
        + Σ (chosen price − tier L standard price) × qty     items the customer can choose (upgrades; can be negative)
        + Σ price × qty                                      site extras (add-ons)
        + other fixed items − discount
The payment plan is worked out from the total, so it always adds up."""

import math
from datetime import date, timedelta

from app.models import Quote
from app.schemas.quotes import AreaLine, Choice, PayRow, Pick, QuoteData, QuoteOut
from app.services.catalog import photo_url

ROUND = 1000 * 100  # plan amounts are rounded to ₹1,000; the last row takes the difference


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


def _variant(p: Pick, option: str, tier: int):
    o = next((o for o in p.alternatives if o.name == option), None)
    return o.variants[tier - 1] if o and len(o.variants) >= tier else None


def _set_choice(p: Pick, option: str, tier: int) -> None:
    v = _variant(p, option, tier)
    if v is None:
        return
    p.option, p.tier, p.brand, p.model, p.spec, p.price_paise = option, tier, v.brand, v.model, v.spec, v.price_paise
    p.photo_file_id, p.photo_link, p.link = v.photo_file_id, v.photo_link, v.link


def standard_for(p: Pick, level: int) -> tuple[str, int]:
    """(option, tier) that is standard for this item in tier `level`. Fixed items always use their tier 1 standard."""
    lv = level if p.tiered else 1
    return p.standard_by_tier.get(str(lv)) or p.standard_option or (p.alternatives[0].name if p.alternatives else p.option), lv


def apply_tier(d: QuoteData, level: int) -> QuoteData:
    """Show / choose tier `level`: every item goes to that tier's standard choice. Add-ons stay as they are."""
    d.tier_level = level
    d.tier_name = d.tier_names.get(str(level), d.tier_name)
    for p in d.picks:
        if not p.addon and p.alternatives:
            _set_choice(p, *standard_for(p, level))
    return d


def normalise(d: QuoteData) -> QuoteData:
    for a in d.areas:
        a.sqft = area_sqft(a)
    if d.tier_names:
        d.tier_name = d.tier_names.get(str(d.tier_level), d.tier_name)
    for p in d.picks:
        p.photo_url = None
        if p.per == "sqft" or not p.qty_manual:
            p.qty = default_qty(p.per, d)  # quantities follow the plan unless typed in
        if not p.addon and p.alternatives:
            opt, lv = standard_for(p, d.tier_level)
            if not p.tiered:
                _set_choice(p, opt, lv)  # fixed items cannot be changed
            p.standard_option = opt
            sv = _variant(p, opt, lv)
            p.standard_price_paise = sv.price_paise if sv else p.price_paise
    d.payment.rows = plan_rows(d, totals(d)["total_paise"])
    return d


def pick_amount(p: Pick) -> int:
    return round((p.price_paise if p.addon else p.price_paise - p.standard_price_paise) * p.qty)


def _area_paise(d: QuoteData, level: int) -> int:
    if any(a.rate_paise for a in d.areas) or d.premiums:
        prem = d.premiums.get(str(level), 0)
        return sum(a.sqft * (a.rate_paise + prem) for a in d.areas)
    return sum(a.sqft for a in d.areas) * d.rate_per_sqft_paise  # older quotes: one rate


def totals(d: QuoteData) -> dict:
    sqft = sum(a.sqft for a in d.areas)
    area = _area_paise(d, d.tier_level)
    changes = sum(pick_amount(p) for p in d.picks if not p.addon)
    addons = sum(pick_amount(p) for p in d.picks if p.addon)
    fixed = sum(f.amount_paise for f in d.fixed)
    base = addons + fixed - d.discount_paise
    return {
        "built_up_sqft": sqft,
        "area_paise": area,
        "changes_paise": changes,
        "addons_paise": addons,
        "fixed_paise": fixed,
        "total_paise": max(area + changes + base, 0),
        "payment_total_paise": sum(r.amount_paise for r in d.payment.rows),
        # each tier with its own standard choices, for the customer to compare
        "tier_totals": {str(lv): max(_area_paise(d, lv) + base, 0) for lv in (1, 2, 3)} if d.premiums else {},
    }


def _add_months(day: date, months: int) -> date:
    y, m = divmod(day.month - 1 + months, 12)
    nxt = date(day.year + y, m + 1, 1)
    last = ((nxt.replace(day=28) + timedelta(days=4)).replace(day=1) - timedelta(days=1)).day
    return nxt.replace(day=min(day.day, last))


def plan_rows(d: QuoteData, total: int) -> list[PayRow]:
    """Amounts for the plan: stages by percent, or advance + equal instalments every 2 weeks / every month.
    Always adds up to the total."""
    p = d.payment
    if p.kind in ("monthly", "biweekly") and p.count:
        step = (lambda k: _add_months(d.start_date, k)) if p.kind == "monthly" else (lambda k: d.start_date + timedelta(days=14 * k))
        word = "Month" if p.kind == "monthly" else "Instalment"
        adv = round(total * (p.advance_percent or 0) / 100 / ROUND) * ROUND
        each = (total - adv) // p.count // ROUND * ROUND
        rows = [PayRow(label="Advance", when="At signing the agreement", percent=p.advance_percent, amount_paise=adv, due_date=d.start_date)]
        for k in range(1, p.count + 1):
            rows.append(PayRow(label=f"{word} {k}", amount_paise=total - adv - each * (p.count - 1) if k == p.count else each,
                               due_date=step(k) if d.start_date else None))
        return rows
    if p.kind == "stages" and p.rows:
        out, used = [], 0
        for i, r in enumerate(p.rows):
            amt = total - used if i == len(p.rows) - 1 else round(total * (r.percent or 0) / 100 / ROUND) * ROUND
            used += amt
            out.append(r.model_copy(update={"amount_paise": amt}))
        return out
    return p.rows  # older quotes with typed amounts


def apply_choices(d: QuoteData, choices: list[Choice]) -> QuoteData:
    """Put the customer's choices into the quote, priced only from the alternatives copied into it.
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
        if not p.addon and not p.tiered:
            raise ValueError(f"{c.item} is the same in every tier")
        if _variant(p, c.option, c.tier) is None:
            raise ValueError(f"{c.item}: {c.option} tier {c.tier} is not on offer")
        p = p.model_copy(deep=True)
        _set_choice(p, c.option, c.tier)
        picks[idx] = p
    return d.model_copy(update={"picks": picks})


def quote_out(q: Quote) -> QuoteOut:
    d = QuoteData.model_validate(q.data)
    for p in d.picks:
        p.photo_url = photo_url(p.photo_file_id, p.photo_link)
        for o in p.alternatives:
            for v in o.variants:
                v.photo_url = photo_url(v.photo_file_id, v.photo_link)
    return QuoteOut.model_validate(q).model_copy(update={"data": d, **totals(d)})
