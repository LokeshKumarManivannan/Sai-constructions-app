"""Catalog read/write, first-time seeding, and the spreadsheet the owner fills in and imports back."""

import io
import uuid

from openpyxl import Workbook, load_workbook
from openpyxl.styles import Alignment, Font, PatternFill
from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session

from app.models import CatalogItem, CatalogOption, CatalogVariant, QuoteTier
from app.schemas.quotes import CatalogOut, ExtraLine, ItemIn, ItemOut, OptionIn, OptionOut, TierOut, VariantIn, VariantOut
from app.config import settings
from app.services.catalog_seed import CATALOG, NOT_INCLUDED, TIERS, art, tiered
from app.services.files import signed_url

PERS = {"sqft": "per sq.ft built-up", "bathroom": "per bathroom", "bedroom": "per bedroom", "kitchen": "per kitchen",
        "window": "per window", "floor": "per floor", "fixed": "one for the house", "running_ft": "per running ft"}


class ImportError_(ValueError):
    """Spreadsheet problems, one message per bad row."""

    def __init__(self, problems: list[str]):
        super().__init__("; ".join(problems[:20]))
        self.problems = problems


def photo_url(file_id, link) -> str | None:
    """Uploaded photo, else the photo link. A link starting with / is one of the app's own drawings."""
    if file_id:
        return signed_url(file_id)
    if link and link.startswith("/"):
        return f"{settings.app_base_url.rstrip('/')}{link}"
    return link


# ---------- seed ----------
def ensure_seeded(db: Session) -> None:
    if db.scalar(select(func.count()).select_from(QuoteTier)):
        return
    for t in TIERS:
        db.add(QuoteTier(level=t["level"], name=t["name"], premium_per_sqft_paise=t["premium"] * 100, note=t["note"], extras=NOT_INCLUDED))
    items = []
    for gi, (grp, rows) in enumerate(CATALOG):
        for si, it in enumerate(rows):
            items.append(ItemIn(group=grp, name=it["name"], per=it["per"], addon=it["addon"], tiered=tiered(it["name"]), note=it["note"],
                                standard={str(k): v for k, v in it["standard"].items()},
                                options=[OptionIn(name=on, variants=[VariantIn(tier=i + 1, brand=x["brand"], model=x["model"], spec=x["spec"], price_paise=x["price"] * 100, photo_link=art(it["name"], on))
                                                                     for i, x in enumerate(vs)]) for on, vs in it["options"].items()]))
    replace_items(db, items)
    db.flush()


# ---------- read ----------
def read(db: Session) -> CatalogOut:
    ensure_seeded(db)
    tiers = [TierOut.model_validate(t) for t in db.scalars(select(QuoteTier).order_by(QuoteTier.level))]
    items = list(db.scalars(select(CatalogItem).order_by(CatalogItem.grp_seq, CatalogItem.seq)))
    opts = list(db.scalars(select(CatalogOption).order_by(CatalogOption.seq)))
    vars_ = list(db.scalars(select(CatalogVariant).order_by(CatalogVariant.tier)))
    by_opt: dict[uuid.UUID, list] = {}
    for x in vars_:
        by_opt.setdefault(x.option_id, []).append(VariantOut(
            tier=x.tier, brand=x.brand, model=x.model, spec=x.spec, price_paise=x.price_paise, photo_file_id=x.photo_file_id,
            photo_link=x.photo_link, link=x.link, photo_url=photo_url(x.photo_file_id, x.photo_link)))
    by_item: dict[uuid.UUID, list] = {}
    for o in opts:
        by_item.setdefault(o.item_id, []).append(OptionOut(name=o.name, variants=by_opt.get(o.id, [])))
    out = [ItemOut(id=i.id, group=i.grp, name=i.name, per=i.per, addon=i.addon, tiered=i.tiered, note=i.note, standard=i.standard, options=by_item.get(i.id, []))
           for i in items]
    groups = list(dict.fromkeys(i.group for i in out))
    return CatalogOut(tiers=tiers, groups=groups, items=out)


# ---------- write ----------
def _standard(it: ItemIn) -> dict[str, str]:
    names = [o.name for o in it.options]
    return {str(t): (it.standard.get(str(t)) if it.standard.get(str(t)) in names else names[0]) for t in (1, 2, 3)}


def _write_options(db: Session, item_id: uuid.UUID, it: ItemIn) -> None:
    db.execute(delete(CatalogOption).where(CatalogOption.item_id == item_id))  # variants cascade
    db.flush()
    for oi, o in enumerate(it.options):
        opt = CatalogOption(item_id=item_id, name=o.name, seq=oi)
        db.add(opt)
        db.flush()
        for v in o.variants:
            db.add(CatalogVariant(option_id=opt.id, **v.model_dump()))


def save_item(db: Session, it: ItemIn, item_id: uuid.UUID | None = None) -> CatalogItem:
    groups = list(db.scalars(select(CatalogItem.grp).group_by(CatalogItem.grp).order_by(func.min(CatalogItem.grp_seq))))
    grp_seq = groups.index(it.group) if it.group in groups else len(groups)
    if item_id is None:
        seq = (db.scalar(select(func.max(CatalogItem.seq)).where(CatalogItem.grp == it.group)) or 0) + 1
        row = CatalogItem(grp=it.group, grp_seq=grp_seq, seq=seq, name=it.name)
        db.add(row)
    else:
        row = db.get(CatalogItem, item_id)
        row.grp, row.grp_seq, row.name = it.group, grp_seq, it.name
    row.per, row.addon, row.tiered, row.note, row.standard = it.per, it.addon, it.tiered, it.note, _standard(it)
    db.flush()
    _write_options(db, row.id, it)
    return row


def replace_items(db: Session, items: list[ItemIn]) -> None:
    """Replace the whole catalog (spreadsheet import). Items keep their id when group + name match."""
    existing = {(i.grp, i.name): i for i in db.scalars(select(CatalogItem))}
    keep = set()
    groups = list(dict.fromkeys(i.group for i in items))
    for si, it in enumerate(items):
        row = existing.get((it.group, it.name))
        if row is None:
            row = CatalogItem(grp=it.group, name=it.name)
            db.add(row)
        row.grp_seq, row.seq = groups.index(it.group), si
        row.per, row.addon, row.tiered, row.note, row.standard = it.per, it.addon, it.tiered, it.note, _standard(it)
        db.flush()
        _write_options(db, row.id, it)
        keep.add(row.id)
    for row in existing.values():
        if row.id not in keep:
            db.delete(row)


# ---------- spreadsheet ----------
COLS = ["Group", "Item", "Per", "Add-on (yes/no)", "Option", "Tier", "Standard in this tier (yes/no)",
        "Brand", "Model", "Details", "Price ₹ per unit", "Photo link", "Product link", "Item note", "Customer can choose (yes/no)"]
PER_BY_LABEL = {v: k for k, v in PERS.items()} | {k: k for k in PERS}


def export_xlsx(db: Session) -> bytes:
    cat = read(db)
    wb = Workbook()
    ws = wb.active
    ws.title = "Catalog"
    ws.append(COLS)
    for it in cat.items:
        for o in it.options:
            for v in o.variants:
                ws.append([it.group, it.name, PERS[it.per], "yes" if it.addon else "no", o.name, v.tier,
                           "yes" if it.standard.get(str(v.tier)) == o.name else "no", v.brand, v.model, v.spec,
                           v.price_paise / 100, v.photo_link or "", v.link or "", it.note, "yes" if it.tiered else "no"])
    head = Font(bold=True, color="FFFFFF")
    fill = PatternFill("solid", fgColor="111111")
    for c in ws[1]:
        c.font, c.fill, c.alignment = head, fill, Alignment(wrap_text=True, vertical="top")
    for col, w in zip("ABCDEFGHIJKLMNO", [22, 30, 18, 10, 24, 6, 12, 28, 30, 40, 12, 30, 30, 30, 12]):
        ws.column_dimensions[col].width = w
    ws.freeze_panes = "C2"

    t = wb.create_sheet("Tiers")
    t.append(["Tier", "Name", "Added ₹ per sq.ft", "Note"])
    for x in cat.tiers:
        t.append([x.level, x.name, x.premium_per_sqft_paise / 100, x.note])
    n = wb.create_sheet("Not included")
    n.append(["What", "Note", "Rate ₹ (optional)", "Per"])
    for e in (cat.tiers[0].extras if cat.tiers else []):
        n.append([e.name, e.note, e.rate_paise / 100 if e.rate_paise is not None else None, e.unit])
    h = wb.create_sheet("How to fill")
    for line in [
        "One row per item + option + tier. Every option needs tier 1, 2 and 3.",
        "Per: " + ", ".join(PERS.values()) + ". It decides the quantity from the plan.",
        "Standard in this tier = yes: this option is in the per sq.ft rate for that tier. One per item and tier.",
        "Price: per unit. For standard items only the difference between choices is charged.",
        "Add-on = yes: not in the per sq.ft rate; its full price is added when the customer wants it.",
        "Customer can choose = no: the same in every tier (cement, steel…); the customer sees it but cannot change it.",
        "Tiers sheet: how much each tier adds per sq.ft to the project's floor rates (Tier 1: 0).",
        "Photo link: a picture on the web (right-click the image > Copy image address). Product link: the product page.",
        "Rows with the same Group + Item update that item; items missing from the sheet are removed.",
    ]:
        h.append([line])
    h.column_dimensions["A"].width = 120
    buf = io.BytesIO()
    wb.save(buf)
    return buf.getvalue()


def _yes(v) -> bool:
    return str(v or "").strip().lower() in ("yes", "y", "true", "1", "ஆம்")


def _money(v, where: str, problems: list[str]) -> int | None:
    if v is None or str(v).strip() == "":
        return None
    try:
        return round(float(str(v).replace(",", "").replace("₹", "").strip()) * 100)
    except ValueError:
        problems.append(f"{where}: price '{v}' is not a number")
        return None


def parse_xlsx(data: bytes) -> tuple[list[ItemIn], list[dict], list[ExtraLine] | None]:
    """Returns (items, tiers, not-included). Raises ImportError_ listing every bad row; nothing is half-imported."""
    try:
        wb = load_workbook(io.BytesIO(data), data_only=True)
    except Exception:
        raise ImportError_(["this is not an Excel (.xlsx) file"]) from None
    if "Catalog" not in wb.sheetnames:
        raise ImportError_(["sheet 'Catalog' not found"])
    problems: list[str] = []
    rows = list(wb["Catalog"].iter_rows(values_only=True))
    head = [str(c or "").strip() for c in rows[0]] if rows else []
    if head[: len(COLS)] != COLS and head[: len(COLS) - 1] != COLS[:-1]:
        raise ImportError_(["the first row of 'Catalog' must be the column names from the downloaded sheet"])
    items: dict[tuple, dict] = {}
    for n, r in enumerate(rows[1:], start=2):
        r = list(r) + [None] * len(COLS)
        grp, name, per, addon, opt, tier, std, brand, model, spec, price, plink, link, note, choose = [r[i] for i in range(15)]
        if not any(x not in (None, "") for x in r[:15]):
            continue
        where = f"row {n}"
        grp, name, opt = (str(x or "").strip() for x in (grp, name, opt))
        if not grp or not name or not opt:
            problems.append(f"{where}: Group, Item and Option are needed")
            continue
        per_key = PER_BY_LABEL.get(str(per or "").strip())
        if per_key is None:
            problems.append(f"{where}: Per '{per}' is not one of: {', '.join(PERS.values())}")
            continue
        try:
            tier = int(tier)
            assert tier in (1, 2, 3)
        except Exception:
            problems.append(f"{where}: Tier must be 1, 2 or 3")
            continue
        p = _money(price, where, problems)
        it = items.setdefault((grp, name), {"group": grp, "name": name, "per": per_key, "addon": _yes(addon), "note": str(note or "").strip(),
                                            "tiered": choose in (None, "") or _yes(choose),
                                            "standard": {}, "options": {}})
        o = it["options"].setdefault(opt, {})
        if tier in o:
            problems.append(f"{where}: {name} / {opt} has tier {tier} twice")
        o[tier] = {"tier": tier, "brand": str(brand or "").strip(), "model": str(model or "").strip(), "spec": str(spec or "").strip(),
                   "price_paise": p or 0, "photo_link": plink, "link": link}
        if _yes(std):
            if str(tier) in it["standard"] and it["standard"][str(tier)] != opt:
                problems.append(f"{where}: {name} has two standard options for tier {tier}")
            it["standard"][str(tier)] = opt
    out: list[ItemIn] = []
    for it in items.values():
        try:
            for on, vs in it["options"].items():
                if sorted(vs) != [1, 2, 3]:
                    raise ValueError(f"option '{on}' needs tier 1, 2 and 3")
            out.append(ItemIn(**it | {"options": [{"name": on, "variants": list(vs.values())} for on, vs in it["options"].items()]}))
        except Exception as e:
            msg = getattr(e, "errors", None)
            problems.append(f"{it['group']} / {it['name']}: " + (msg()[0]["msg"] if callable(msg) else str(e)))
    tiers: list[dict] = []
    if "Tiers" in wb.sheetnames:
        for n, r in enumerate(list(wb["Tiers"].iter_rows(values_only=True))[1:], start=2):
            if not r or r[0] in (None, ""):
                continue
            rate = _money(r[2], f"Tiers row {n}", problems)
            tiers.append({"level": int(r[0]), "name": str(r[1] or f"Tier {r[0]}"), "premium": rate or 0, "note": str(r[3] or "") if len(r) > 3 else ""})
    extras = None
    if "Not included" in wb.sheetnames:
        extras = []
        for n, r in enumerate(list(wb["Not included"].iter_rows(values_only=True))[1:], start=2):
            if not r or not r[0]:
                continue
            extras.append(ExtraLine(name=str(r[0]), note=str(r[1] or ""), rate_paise=_money(r[2], f"Not included row {n}", problems), unit=str(r[3] or "")))
    if not out:
        problems.append("no catalog rows found")
    if problems:
        raise ImportError_(problems)
    return out, tiers, extras
