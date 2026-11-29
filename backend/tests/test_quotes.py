"""Catalog, tiers, spreadsheet round trip, and the quote flow: draft -> send -> changes -> v2 -> accept."""

import io

from openpyxl import load_workbook

from tests.helpers import add_supervisor, setup_project

PLAN = {"plot_len_ft": 60, "plot_wid_ft": 30, "floors": 3, "bedrooms": 4, "bathrooms": 4, "kitchens": 1, "windows": 14}
AREAS = [
    {"label": "Ground floor", "len_ft": 53, "wid_ft": 17, "wid_in": 6},
    {"label": "First floor", "len_ft": 55, "wid_ft": 17, "wid_in": 6},
    {"label": "Second floor", "len_ft": 55, "wid_ft": 17, "wid_in": 6},
    {"label": "Head room", "len_ft": 18, "wid_ft": 7, "wid_in": 6},
]


def _cat(client, owner):
    r = client.get("/catalog", headers=owner)
    assert r.status_code == 200, r.text
    return r.json()


def _item(cat, name):
    return next(i for i in cat["items"] if i["name"] == name)


def test_seeded_catalog_has_options_and_tiers(client, owner):
    cat = _cat(client, owner)
    assert [(t["level"], t["premium_per_sqft_paise"]) for t in cat["tiers"]] == [(1, 0), (2, 400_00), (3, 800_00)]
    assert "Bathroom" in cat["groups"] and "Kitchen" in cat["groups"]
    windows = _item(cat, "Windows")
    assert [o["name"] for o in windows["options"]] == ["UPVC", "Wood"]
    assert windows["standard"] == {"1": "UPVC", "2": "UPVC", "3": "Wood"} and windows["tiered"] is True
    assert _item(cat, "Cement")["tiered"] is False  # construction standard: same in every tier
    assert all(len(o["variants"]) == 3 for i in cat["items"] for o in i["options"])
    assert _item(cat, "Sump")["addon"] is True
    assert len(_cat(client, owner)["items"]) == len(cat["items"])  # seeded once


def test_edit_item_with_photo_link(client, owner):
    cat = _cat(client, owner)
    wc = _item(cat, "Western closet")
    f = client.post("/files", files={"file": ("wc.png", b"\x89PNG\r\n\x1a\n" + b"0" * 64, "image/png")}, headers=owner).json()
    wc["options"][0]["variants"][1] |= {"photo_file_id": f["id"], "link": "www.parryware.in/x", "brand": "Parryware Verve"}
    body = {k: wc[k] for k in ("group", "name", "per", "addon", "note", "standard", "options")}
    r = client.put(f"/catalog/items/{wc['id']}", json=body, headers=owner)
    assert r.status_code == 200, r.text
    v = _item(r.json(), "Western closet")["options"][0]["variants"][1]
    assert v["brand"] == "Parryware Verve" and v["link"] == "https://www.parryware.in/x" and v["photo_url"]
    bad = body | {"options": [{"name": "x", "variants": [{"tier": 1}, {"tier": 1}, {"tier": 2}]}]}
    assert client.put(f"/catalog/items/{wc['id']}", json=bad, headers=owner).status_code == 422


def test_spreadsheet_round_trip(client, owner):
    cat = _cat(client, owner)
    url = client.post("/exports/link", json={"kind": "catalog"}, headers=owner).json()["url"]
    data = client.get(url.split("8000", 1)[-1] if "8000" in url else url).content
    wb = load_workbook(io.BytesIO(data))
    ws = wb["Catalog"]
    rows = list(ws.iter_rows(min_row=2))
    assert len(rows) == sum(len(o["variants"]) for i in cat["items"] for o in i["options"])
    # change a brand and price, and the tier 1 rate
    for r in rows:
        if r[1].value == "Switches and sockets" and r[5].value == 1:
            r[7].value, r[10].value = "Anchor Penta", 5
    wb["Tiers"]["C3"] = 450
    buf = io.BytesIO()
    wb.save(buf)
    r = client.post("/catalog/spreadsheet", files={"file": ("c.xlsx", buf.getvalue(), "application/octet-stream")}, headers=owner)
    assert r.status_code == 200, r.text
    new = r.json()
    v = _item(new, "Switches and sockets")["options"][0]["variants"][0]
    assert v["brand"] == "Anchor Penta" and v["price_paise"] == 500
    assert new["tiers"][1]["premium_per_sqft_paise"] == 450_00
    assert _item(new, "Switches and sockets")["id"] == _item(cat, "Switches and sockets")["id"]  # same item, updated

    # a bad sheet changes nothing and lists the problems
    ws = wb["Catalog"]
    ws.cell(row=2, column=6).value = 7
    ws.cell(row=3, column=3).value = "per elephant"
    buf = io.BytesIO()
    wb.save(buf)
    r = client.post("/catalog/spreadsheet", files={"file": ("c.xlsx", buf.getvalue(), "application/octet-stream")}, headers=owner)
    assert r.status_code == 422
    assert len(r.json()["detail"]["problems"]) >= 2
    assert _item(_cat(client, owner), "Switches and sockets")["options"][0]["variants"][0]["brand"] == "Anchor Penta"


RATES = {"Ground floor": 1950_00, "First floor": 1950_00, "Second floor": 1950_00, "Head room": 1950_00}


def _draft(client, owner, p):
    q = client.post(f"/projects/{p['id']}/quotes", json={}, headers=owner).json()
    areas = [a | {"rate_paise": RATES[a["label"]]} for a in AREAS]
    return client.put(f"/quotes/{q['id']}", json=q["data"] | {"plan": PLAN, "areas": areas}, headers=owner).json()


def test_full_flow_customer_picks_tier(client, owner):
    p, cust = setup_project(client, owner, milestones=())
    q = _draft(client, owner, p)
    assert q["version"] == 1 and len(q["data"]["tier_names"]) == 3
    assert client.get(f"/projects/{p['id']}/quotes", headers=cust).json() == []  # draft hidden
    assert q["built_up_sqft"] == 2989 and q["area_paise"] == 2989 * 1950_00 == q["total_paise"]
    assert q["tier_totals"] == {"1": 2989 * 1950_00, "2": 2989 * 2350_00, "3": 2989 * 2750_00}
    plan = q["data"]["payment"]["rows"]
    assert len(plan) == 9 and sum(r["amount_paise"] for r in plan) == q["total_paise"]  # always adds up
    wc = next(x for x in q["data"]["picks"] if x["item"] == "Western closet")
    assert wc["qty"] == 4 and wc["alternatives"] and wc["standard_by_tier"]["3"].startswith("Wall hung")

    # site extra: sump
    cat = _cat(client, owner)
    q = client.post(f"/quotes/{q['id']}/addons/{_item(cat, 'Sump')['id']}", headers=owner).json()
    assert q["addons_paise"] == 1_20_000_00
    q = client.post(f"/quotes/{q['id']}/send", headers=owner).json()
    assert q["status"] == "sent"
    assert client.post(f"/quotes/{q['id']}/accept", headers=cust).status_code == 409  # not final yet

    # customer: Tier 2, but a concealed diverter (tier 3) in the bathrooms; cannot change cement
    bad = {"tier_level": 2, "choices": [{"group": "Structure and materials", "item": "Cement", "option": "Cement", "tier": 3}]}
    assert client.post(f"/quotes/{q['id']}/changes", json=bad, headers=cust).status_code == 422
    mine = {"tier_level": 2, "choices": [{"group": "Bathroom", "item": "Shower and mixer", "option": "Concealed diverter", "tier": 3}]}
    r = client.post(f"/quotes/{q['id']}/changes", json=mine, headers=cust).json()
    assert r["status"] == "changes_requested" and r["customer_tier"] == 2

    final = client.post(f"/projects/{p['id']}/quotes", json={"use_customer_choices": True}, headers=owner).json()
    d = final["data"]
    assert final["version"] == 2 and d["final"] and d["tier_level"] == 2
    picks = {x["item"]: x for x in d["picks"]}
    sh = picks["Shower and mixer"]
    assert sh["option"] == "Concealed diverter" and sh["tier"] == 3 and picks["Western closet"]["tier"] == 2
    assert picks["Cement"]["tier"] == 1  # fixed items stay
    assert final["total_paise"] == 2989 * 2350_00 + (sh["price_paise"] - sh["standard_price_paise"]) * 4 + 1_20_000_00
    client.post(f"/quotes/{final['id']}/send", headers=owner)
    assert [(x["version"], x["status"]) for x in client.get(f"/projects/{p['id']}/quotes", headers=cust).json()] == [(2, "sent"), (1, "superseded")]
    assert client.post(f"/quotes/{final['id']}/accept", headers=cust).json()["status"] == "accepted"
    proj = client.get(f"/projects/{p['id']}", headers=owner).json()
    assert proj["contract_value_paise"] == final["total_paise"]
    ms = client.get(f"/projects/{p['id']}/milestones", headers=owner).json()
    assert sum(m["amount_due_paise"] for m in ms) == final["total_paise"]
    assert client.post(f"/projects/{p['id']}/quotes", json={}, headers=owner).status_code == 409

    # the floor rates are remembered for the next project
    p2 = client.post("/projects", json={"customer_id": p["customer_id"], "name": "Next", "contract_value_paise": 0}, headers=owner).json()
    q2 = client.post(f"/projects/{p2['id']}/quotes", json={}, headers=owner).json()
    assert q2["data"]["rate_defaults"]["Ground floor"] == 1950_00


def test_monthly_plan_adds_up(client, owner):
    p, _ = setup_project(client, owner, milestones=())
    q = _draft(client, owner, p)
    plan = {"kind": "monthly", "advance_percent": 10, "count": 12, "rows": []}
    q = client.put(f"/quotes/{q['id']}", json=q["data"] | {"payment": plan, "start_date": "2027-01-31"}, headers=owner).json()
    rows = q["data"]["payment"]["rows"]
    assert len(rows) == 13 and sum(r["amount_paise"] for r in rows) == q["total_paise"]
    assert rows[1]["due_date"] == "2027-02-28" and rows[2]["due_date"] == "2027-03-31"


def test_access(client, owner):
    p, cust = setup_project(client, owner)
    _, sh = add_supervisor(client, owner, p["id"])
    assert client.get("/catalog", headers=cust).status_code == 403
    assert client.post(f"/projects/{p['id']}/quotes", json={}, headers=cust).status_code == 403
    q = client.post(f"/projects/{p['id']}/quotes", json={}, headers=owner).json()
    assert client.get(f"/projects/{p['id']}/quotes", headers=sh).status_code == 403
    assert client.post(f"/quotes/{q['id']}/accept", headers=cust).status_code == 404
    assert client.post(f"/projects/{p['id']}/quotes", json={}, headers=owner).status_code == 409
    assert client.delete(f"/quotes/{q['id']}", headers=owner).status_code == 204
