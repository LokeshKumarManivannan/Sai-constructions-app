"""Builds the construction agreement PDF from an accepted quote (reportlab, Inter font).

Every page carries the agreement number, page x of y, and a QR code to the online verification page,
so a colour printout can always be checked against the signed original."""

import io
from pathlib import Path

from reportlab.graphics import renderPDF
from reportlab.graphics.barcode.qr import QrCodeWidget
from reportlab.graphics.shapes import Drawing
from reportlab.lib import colors
from reportlab.lib.enums import TA_RIGHT
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import mm
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen import canvas
from reportlab.platypus import KeepTogether, PageBreak, Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

from app.schemas.agreements import AgreementDetails
from app.schemas.quotes import QuoteData
from app.services.quotes import pick_amount, totals

FONTS = Path(__file__).resolve().parent.parent / "assets" / "fonts"
pdfmetrics.registerFont(TTFont("Inter", str(FONTS / "Inter-Regular.ttf")))
pdfmetrics.registerFont(TTFont("Inter-SemiBold", str(FONTS / "Inter-SemiBold.ttf")))

INK = colors.HexColor("#111111")
MUTED = colors.HexColor("#6B6560")
LINE = colors.HexColor("#E3E0DC")
ORANGE = colors.HexColor("#E8642C")
SOFT = colors.HexColor("#FBE6DB")

st = {
    "title": ParagraphStyle("title", fontName="Inter-SemiBold", fontSize=20, leading=24, textColor=INK, spaceAfter=2),
    "h2": ParagraphStyle("h2", fontName="Inter-SemiBold", fontSize=12.5, leading=16, textColor=INK, spaceBefore=10, spaceAfter=4),
    "h3": ParagraphStyle("h3", fontName="Inter-SemiBold", fontSize=10.5, leading=14, textColor=INK, spaceBefore=6, spaceAfter=2),
    "body": ParagraphStyle("body", fontName="Inter", fontSize=10, leading=14.5, textColor=INK),
    "small": ParagraphStyle("small", fontName="Inter", fontSize=8.5, leading=11.5, textColor=MUTED),
    "cell": ParagraphStyle("cell", fontName="Inter", fontSize=9, leading=12, textColor=INK),
    "cellb": ParagraphStyle("cellb", fontName="Inter-SemiBold", fontSize=9, leading=12, textColor=INK),
    "cellr": ParagraphStyle("cellr", fontName="Inter", fontSize=9, leading=12, textColor=INK, alignment=TA_RIGHT),
    "cellrb": ParagraphStyle("cellrb", fontName="Inter-SemiBold", fontSize=9.5, leading=12, textColor=INK, alignment=TA_RIGHT),
}


# ---------- money ----------
def inr(paise: int) -> str:
    """₹12,34,567 (Indian grouping, whole rupees)."""
    neg, r = paise < 0, abs(round(paise / 100))
    s = str(r)
    if len(s) > 3:
        head, tail = s[:-3], s[-3:]
        parts = []
        while len(head) > 2:
            parts.insert(0, head[-2:])
            head = head[:-2]
        if head:
            parts.insert(0, head)
        s = ",".join(parts) + "," + tail
    return f"{'−' if neg else ''}₹{s}"


_ONES = "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen".split()
_TENS = "_ _ twenty thirty forty fifty sixty seventy eighty ninety".split()


def _two(n: int) -> str:
    return _ONES[n] if n < 20 else _TENS[n // 10] + ("" if n % 10 == 0 else "-" + _ONES[n % 10])


def _three(n: int) -> str:
    h, rest = divmod(n, 100)
    return ((_ONES[h] + " hundred" + (" " if rest else "")) if h else "") + (_two(rest) if rest or not h else "")


def in_words(paise: int) -> str:
    """6150000_00 -> 'Rupees sixty-one lakh fifty thousand only' (Indian system)."""
    n = round(paise / 100)
    if n == 0:
        return "Rupees zero only"
    parts = []
    for size, name in ((10**7, "crore"), (10**5, "lakh"), (10**3, "thousand")):
        q, n = divmod(n, size)
        if q:
            parts.append(f"{in_words(q * 100)[7:-5] if q >= 1000 else _three(q)} {name}")
    if n:
        parts.append(_three(n))
    return "Rupees " + " ".join(parts) + " only"


# ---------- page furniture ----------
def _page_maker(number: str, verify_url: str):
    class Numbered(canvas.Canvas):
        def __init__(self, *a, **kw):
            super().__init__(*a, **kw)
            self._pages = []

        def showPage(self):
            self._pages.append(dict(self.__dict__))
            self._startPage()

        def save(self):
            total = len(self._pages)
            for p in self._pages:
                self.__dict__.update(p)
                self._furniture(total)
                super().showPage()
            super().save()

        def _furniture(self, total: int):
            w, h = A4
            self.setFillColor(INK)
            self.setFont("Inter-SemiBold", 10)
            self.drawString(18 * mm, h - 13 * mm, "Sai Constructions")
            self.setFont("Inter", 8.5)
            self.setFillColor(MUTED)
            self.drawRightString(w - 18 * mm, h - 13 * mm, f"Construction agreement {number}")
            self.setStrokeColor(ORANGE)
            self.setLineWidth(1.2)
            self.line(18 * mm, h - 15.5 * mm, w - 18 * mm, h - 15.5 * mm)
            # footer: page and QR
            self.setStrokeColor(LINE)
            self.setLineWidth(0.6)
            self.line(18 * mm, 24 * mm, w - 18 * mm, 24 * mm)
            self.setFillColor(MUTED)
            self.setFont("Inter", 8)
            self.drawString(18 * mm, 18 * mm, f"Page {self._pageNumber} of {total}  ·  {number}")
            self.drawString(18 * mm, 13.5 * mm, "Scan the code to check this copy against the signed original:")
            self.setFillColor(INK)
            self.drawString(18 * mm, 9.5 * mm, verify_url)
            qr = QrCodeWidget(verify_url, barLevel="M")
            b = qr.getBounds()
            size = 17 * mm
            d = Drawing(size, size, transform=[size / (b[2] - b[0]), 0, 0, size / (b[3] - b[1]), 0, 0])
            d.add(qr)
            renderPDF.draw(d, self, w - 18 * mm - size, 5 * mm)

    return Numbered


def _table(rows, widths, header=True, total_row=False):
    t = Table(rows, colWidths=widths, repeatRows=1 if header else 0)
    style = [
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("LINEBELOW", (0, 0), (-1, -1), 0.4, LINE),
        ("TOPPADDING", (0, 0), (-1, -1), 4),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
        ("LEFTPADDING", (0, 0), (-1, -1), 4),
        ("RIGHTPADDING", (0, 0), (-1, -1), 4),
    ]
    if header:
        style += [("BACKGROUND", (0, 0), (-1, 0), SOFT), ("LINEBELOW", (0, 0), (-1, 0), 0.8, ORANGE)]
    if total_row:
        style += [("LINEABOVE", (0, -1), (-1, -1), 1, INK)]
    t.setStyle(TableStyle(style))
    return t


def _p(text: str, s: str = "cell") -> Paragraph:
    return Paragraph(str(text).replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace("\n", "<br/>"), st[s])


def _party(label: str, p, extra: str = "") -> Paragraph:
    bits = [f"<font name='Inter-SemiBold'>{_esc(p.name) or '__________'}</font>"]
    if p.relation:
        bits.append(_esc(p.relation))
    if p.age:
        bits.append(f"aged {p.age}")
    if extra:
        bits.append(_esc(extra))
    if p.address:
        bits.append(f"residing at {_esc(p.address)}")
    return Paragraph(", ".join(bits) + f", hereinafter called the <font name='Inter-SemiBold'>{label}</font>.", st["body"])


def _esc(s: str) -> str:
    return (s or "").replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")


FLOORS = {1: "Ground floor", 2: "Ground + 1", 3: "Ground + 2", 4: "Ground + 3", 5: "Ground + 4", 6: "Ground + 5"}


def build_pdf(number: str, d: AgreementDetails, q: QuoteData, version: int, verify_url: str, signatures: list[dict] | None = None,
              sent_fingerprint: str | None = None) -> bytes:
    """The agreement. With `signatures` (after the customer signs) the signature section records who signed, when and
    how, and the fingerprint of the copy that was sent for signing."""
    tot = totals(q)
    W = A4[0] - 36 * mm
    story = []

    story += [
        Paragraph("Construction agreement", st["title"]),
        Paragraph(f"Agreement {number}  ·  {d.agreement_date.strftime('%d %B %Y')}  ·  {_esc(d.place)}  ·  from quote v{version}", st["small"]),
        Spacer(1, 8),
        Paragraph(f"This agreement is made on {d.agreement_date.strftime('%d %B %Y')} at {_esc(d.place)} between:", st["body"]),
        Spacer(1, 4),
        _party("Contractor", d.contractor, f"proprietor of {d.business_name}" if d.business_name else ""),
        Spacer(1, 3),
        Paragraph("and", st["body"]),
        Spacer(1, 3),
        _party("Owner", d.owner),
        Spacer(1, 6),
        Paragraph(f"The Owner has engaged the Contractor to construct a residential building at "
                  f"<font name='Inter-SemiBold'>{_esc(d.site_address) or '__________'}</font>"
                  + (f" ({_esc(d.survey_no)})" if d.survey_no else "") + ", on the terms below.", st["body"]),
        Spacer(1, 8),
    ]

    pl = q.plan
    summary = [
        [_p("Building", "cellb"), _p(FLOORS.get(pl.floors, f"{pl.floors} floors") + (" with stilt parking" if pl.stilt else ""))],
        [_p("Rooms", "cellb"), _p(f"{pl.bedrooms} bedrooms · {pl.bathrooms} bathrooms · {pl.kitchens} kitchen" + ("s" if pl.kitchens != 1 else ""))],
        [_p("Built-up area", "cellb"), _p(f"{tot['built_up_sqft']:,} sq.ft")],
        [_p("Specification", "cellb"), _p(q.tier_name)],
        [_p("Contract value", "cellb"), Paragraph(f"<font name='Inter-SemiBold'>{inr(tot['total_paise'])}</font>  ({in_words(tot['total_paise'])})", st["cell"])],
    ]
    story.append(_table(summary, [38 * mm, W - 38 * mm], header=False))

    story += [Paragraph("Terms", st["h2"])]
    for i, t in enumerate(d.terms, 1):
        story.append(Paragraph(f"{i}.&nbsp;&nbsp;{_esc(t)}", ParagraphStyle("term", parent=st["body"], leftIndent=14, firstLineIndent=-14, spaceAfter=3)))

    # Schedule A: specification
    story += [PageBreak(), Paragraph("Schedule A · Specification", st["h2"]),
              Paragraph("What is included in the contract value. 'Upgrade' items were chosen above the standard and are priced in Schedule B.", st["small"]), Spacer(1, 4)]
    groups = list(dict.fromkeys(p.group for p in q.picks if not p.addon))
    for g in groups:
        rows = [[_p("Item", "cellb"), _p("Brand and model", "cellb"), _p("Details", "cellb"), _p("Qty", "cellb")]]
        for p in [x for x in q.picks if x.group == g and not x.addon]:
            name = p.item + ("  (upgrade)" if pick_amount(p) > 0 else "")
            qty = "" if p.per in ("sqft", "fixed") else f"{p.qty:g}"
            opt = p.option if len(p.alternatives) > 1 else ""  # name the type only when there was a choice
            rows.append([_p(name), _p(" · ".join(x for x in (p.brand, p.model) if x)), _p(" · ".join(x for x in (opt, p.spec) if x)), _p(qty)])
        story.append(KeepTogether([Paragraph(_esc(g), st["h3"]), _table(rows, [42 * mm, 52 * mm, W - 42 * mm - 52 * mm - 14 * mm, 14 * mm])]))

    # Schedule B: price
    story += [PageBreak(), Paragraph("Schedule B · Contract value", st["h2"])]
    rows = [[_p("", "cellb"), _p("Details", "cellb"), _p("Amount", "cellrb")]]
    prem = q.premiums.get(str(q.tier_level), 0)
    per_floor = any(a.rate_paise for a in q.areas)
    for a in q.areas:
        dims = f"{a.len_ft:g}'{f'{a.len_in:g}\"' if a.len_in else ''} × {a.wid_ft:g}'{f'{a.wid_in:g}\"' if a.wid_in else ''}" if (a.len_ft or a.wid_ft) else ""
        if per_floor:
            rate = a.rate_paise + prem
            rows.append([_p(a.label), _p(f"{dims}  ·  {a.sqft:,} sq.ft × {inr(rate)}" if dims else f"{a.sqft:,} sq.ft × {inr(rate)}"), _p(inr(a.sqft * rate), "cellr")])
        else:
            rows.append([_p(a.label), _p(dims), _p(f"{a.sqft:,} sq.ft", "cellr")])
    if per_floor:
        rows.append([_p("Built-up area", "cellb"), _p(f"{tot['built_up_sqft']:,} sq.ft · {q.tier_name}" + (f" (floor rate + {inr(prem)} per sq.ft)" if prem else "")), _p(inr(tot["area_paise"]), "cellr")])
    else:
        rows.append([_p("Built-up area × rate", "cellb"), _p(f"{tot['built_up_sqft']:,} sq.ft × {inr(q.rate_per_sqft_paise)} ({q.tier_name})"), _p(inr(tot["area_paise"]), "cellr")])
    for p in [x for x in q.picks if not x.addon and pick_amount(x) != 0]:
        chosen = f"{p.option}, " if p.option != p.standard_option else ""
        std = f" ({p.standard_option})" if p.option != p.standard_option else ""
        rows.append([_p(f"Change: {p.item}"), _p(f"{chosen}Tier {p.tier}: {p.brand}, instead of the Tier {q.tier_level} standard{std}"), _p(inr(pick_amount(p)), "cellr")])
    for p in [x for x in q.picks if x.addon]:
        rows.append([_p(f"Add-on: {p.item}"), _p(" · ".join(x for x in (p.option, p.brand, p.model) if x)), _p(inr(pick_amount(p)), "cellr")])
    for f in q.fixed:
        rows.append([_p(f.label), _p(f.note), _p(inr(f.amount_paise), "cellr")])
    if q.discount_paise:
        rows.append([_p("Discount"), _p(q.discount_note), _p(inr(-q.discount_paise), "cellr")])
    rows.append([_p("Contract value", "cellb"), _p(in_words(tot["total_paise"])), _p(inr(tot["total_paise"]), "cellrb")])
    story.append(_table(rows, [48 * mm, W - 48 * mm - 30 * mm, 30 * mm], total_row=True))

    # Schedule C: payment plan
    rows = [[_p("Payment", "cellb"), _p("When", "cellb"), _p("Amount", "cellrb")]]
    for r in q.payment.rows:
        when = " · ".join(x for x in (r.when, r.due_date.strftime("%d %b %Y") if r.due_date else "") if x)
        rows.append([_p(r.label + (f" ({r.percent:g}%)" if r.percent is not None else "")), _p(when), _p(inr(r.amount_paise), "cellr")])
    rows.append([_p("Total", "cellb"), _p(""), _p(inr(sum(r.amount_paise for r in q.payment.rows)), "cellrb")])
    story.append(KeepTogether([Paragraph("Schedule C · Payment plan", st["h2"]), _table(rows, [55 * mm, W - 55 * mm - 30 * mm, 30 * mm], total_row=True)]))

    # Schedule D: timeline
    if q.phases:
        rows = [[_p("Phase", "cellb"), _p("Weeks", "cellrb")]]
        rows += [[_p(f"{i}. {p.name}"), _p(f"{p.weeks:g}", "cellr")] for i, p in enumerate(q.phases, 1)]
        rows.append([_p("Total" + (f" from {q.start_date.strftime('%d %b %Y')}" if q.start_date else ""), "cellb"), _p(f"{sum(p.weeks for p in q.phases):g}", "cellrb")])
        story.append(KeepTogether([Paragraph("Schedule D · Timeline (tentative)", st["h2"]), _table(rows, [W - 25 * mm, 25 * mm], total_row=True)]))

    # Schedule E: not included
    if q.extras:
        rows = [[_p("Item", "cellb"), _p("Note", "cellb"), _p("Rate", "cellrb")]]
        rows += [[_p(e.name), _p(e.note), _p(f"{inr(e.rate_paise)} {e.unit}".strip() if e.rate_paise else "", "cellr")] for e in q.extras]
        story.append(KeepTogether([Paragraph("Schedule E · Not included and extra rates", st["h2"]), _table(rows, [70 * mm, W - 70 * mm - 38 * mm, 38 * mm])]))

    # signatures
    signed_by = {s_.get("role"): s_ for s_ in signatures or []}

    def sign_box(role, name):
        rec = signed_by.get({"Contractor": "contractor", "Owner": "customer"}.get(role, ""))
        mark = (Paragraph(f"Signed in app · {_esc(rec.get('at', '').replace('T', ' ')[:16])} UTC", st["small"]) if rec else Spacer(1, 0))
        return [Spacer(1, 26), mark, Table([[""]], colWidths=[70 * mm], style=[("LINEABOVE", (0, 0), (-1, -1), 0.8, INK)]),
                Paragraph(f"<font name='Inter-SemiBold'>{role}</font>", st["cell"]), Paragraph(_esc(rec.get("name") if rec else name), st["small"])]

    w1, w2 = (d.witnesses + [None, None])[:2]
    sig = Table([[sign_box("Contractor", d.contractor.name), sign_box("Owner", d.owner.name)],
                 [sign_box("Witness 1", (w1.name if w1 else "") + (f", {w1.address}" if w1 and w1.address else "")),
                  sign_box("Witness 2", (w2.name if w2 else "") + (f", {w2.address}" if w2 and w2.address else ""))]],
                colWidths=[W / 2, W / 2])
    sig.setStyle(TableStyle([("VALIGN", (0, 0), (-1, -1), "TOP"), ("LEFTPADDING", (0, 0), (-1, -1), 0)]))
    if signatures:
        note = ("Signed by both parties in the Sai Constructions app (typed name and consent, with time and phone recorded). "
                f"Fingerprint of the copy sent for signing: {sent_fingerprint}. Check it at the QR link.")
    else:
        note = "To be signed by both parties in the Sai Constructions app. A printed copy may also be signed by hand."
    story += [Spacer(1, 10), KeepTogether([Paragraph("Signatures", st["h2"]), Paragraph(_esc(note), st["small"]), sig])]

    buf = io.BytesIO()
    doc = SimpleDocTemplate(buf, pagesize=A4, leftMargin=18 * mm, rightMargin=18 * mm, topMargin=22 * mm, bottomMargin=30 * mm,
                            title=f"Construction agreement {number}", author="Sai Constructions")
    doc.build(story, canvasmaker=_page_maker(number, verify_url))
    return buf.getvalue()
