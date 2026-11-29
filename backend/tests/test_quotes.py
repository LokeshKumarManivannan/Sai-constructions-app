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
    assert [t["level"] for t in cat["tiers"]] == [1, 2, 3] and cat["tiers"][0]["rate_per_sqft_paise"] == 1950_00
    assert "Bathroom" in cat["groups"] and "Kitchen" in cat["groups"]
    windows = _item(cat, "Windows")
    assert [o["name"] for o in windows["options"]] == ["UPVC", "Wood"]
    assert windows["standard"] == {"1": "UPVC", "2": "UPVC", "3": "Wood"}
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
    wb["Tiers"]["C2"] = 2000
    buf = io.BytesIO()
    wb.save(buf)
    r = client.post("/catalog/spreadsheet", files={"file": ("c.xlsx", buf.getvalue(), "application/octet-stream")}, headers=owner)
    assert r.status_code == 200, r.text
    new = r.json()
    v = _item(new, "Switches and sockets")["options"][0]["variants"][0]
    assert v["brand"] == "Anchor Penta" and v["price_paise"] == 500
    assert new["tiers"][0]["rate_per_sqft_paise"] == 2000_00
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


def _plan_rows(total):
    a = total * 10 // 100
    return {"kind": "stages", "rows": [{"label": "Advance", "amount_paise": a}, {"label": "Balance", "amount_paise": total - a}]}


def test_full_flow_with_upgrades_and_addons(client, owner):
    p, cust = setup_project(client, owner, milestones=())
    q = client.post(f"/projects/{p['id']}/quotes", json={"tier_level": 1}, headers=owner).json()
    assert q["version"] == 1 and q["data"]["tier_level"] == 1
    assert client.get(f"/projects/{p['id']}/quotes", headers=cust).json() == []  # draft hidden

    q = client.put(f"/quotes/{q['id']}", json=q["data"] | {"plan": PLAN, "areas": AREAS}, headers=owner).json()
    assert q["built_up_sqft"] == 2989 and q["area_paise"] == 2989 * 1950_00
    assert q["changes_paise"] == 0 and q["total_paise"] == q["area_paise"]
    picks = q["data"]["picks"]
    wc = next(x for x in picks if x["item"] == "Western closet")
    assert wc["qty"] == 4 and wc["option"] == "Floor mounted"  # follows bathrooms in the plan

    # customer wants tier 3 wall hung closets (upgrade, ×4) and a sump (add-on)
    cat = _cat(client, owner)
    hung = next(o for o in _item(cat, "Western closet")["options"] if o["name"].startswith("Wall hung"))["variants"][2]
    wc |= {"option": hung and "Wall hung, concealed cistern", "tier": 3, "brand": hung["brand"], "price_paise": hung["price_paise"]}
    sump = _item(cat, "Sump")
    s12 = sump["options"][0]["variants"][1]
    picks.append({"item_id": sump["id"], "group": sump["group"], "item": "Sump", "per": "fixed", "addon": True, "option": "RCC sump",
                  "tier": 2, "brand": s12["brand"], "model": s12["model"], "price_paise": s12["price_paise"]})
    q = client.put(f"/quotes/{q['id']}", json=q["data"] | {"picks": picks}, headers=owner).json()
    assert q["changes_paise"] == (hung["price_paise"] - wc["standard_price_paise"]) * 4
    assert q["addons_paise"] == 1_75_000_00
    total = q["total_paise"]
    assert total == q["area_paise"] + q["changes_paise"] + q["addons_paise"]

    # plan follows bathrooms: 5 bathrooms -> 5 closets
    q = client.put(f"/quotes/{q['id']}", json=q["data"] | {"plan": PLAN | {"bathrooms": 5}}, headers=owner).json()
    assert next(x for x in q["data"]["picks"] if x["item"] == "Western closet")["qty"] == 5
    total = q["total_paise"]

    assert client.post(f"/quotes/{q['id']}/send", headers=owner).status_code == 422  # no plan yet
    q = client.put(f"/quotes/{q['id']}", json=q["data"] | {"payment": _plan_rows(total)}, headers=owner).json()
    assert client.post(f"/quotes/{q['id']}/send", headers=owner).json()["status"] == "sent"
    assert client.put(f"/quotes/{q['id']}", json=q["data"], headers=owner).status_code == 409  # frozen

    n = [x for x in client.get("/notifications", headers=cust).json() if x["kind"] == "quote_sent"]
    assert len(n) == 1 and n[0]["amount_paise"] == total
    assert client.post(f"/quotes/{q['id']}/changes", json={"note": "Can we see Tier 2?"}, headers=cust).json()["status"] == "changes_requested"

    # v2 on tier 2: standard choices reset, add-ons kept
    v2 = client.post(f"/projects/{p['id']}/quotes", json={"tier_level": 2}, headers=owner).json()
    assert v2["version"] == 2 and v2["data"]["tier_level"] == 2 and v2["changes_paise"] == 0
    assert v2["addons_paise"] == 1_75_000_00
    assert next(x for x in v2["data"]["picks"] if x["item"] == "Western closet")["option"] == "Wall hung, concealed cistern"
    v2 = client.put(f"/quotes/{v2['id']}", json=v2["data"] | {"payment": _plan_rows(v2["total_paise"])}, headers=owner).json()
    client.post(f"/quotes/{v2['id']}/send", headers=owner)
    assert [(x["version"], x["status"]) for x in client.get(f"/projects/{p['id']}/quotes", headers=cust).json()] == [(2, "sent"), (1, "superseded")]

    assert client.post(f"/quotes/{v2['id']}/accept", headers=cust).json()["status"] == "accepted"
    proj = client.get(f"/projects/{p['id']}", headers=owner).json()
    assert proj["contract_value_paise"] == v2["total_paise"]
    ms = client.get(f"/projects/{p['id']}/milestones", headers=owner).json()
    assert sum(m["amount_due_paise"] for m in ms) == v2["total_paise"]
    assert client.post(f"/projects/{p['id']}/quotes", json={}, headers=owner).status_code == 409


def test_access(client, owner):
    p, cust = setup_project(client, owner)
    _, sh = add_supervisor(client, owner, p["id"])
    assert client.get("/catalog", headers=cust).status_code == 403
    assert client.post(f"/projects/{p['id']}/quotes", json={"tier_level": 1}, headers=cust).status_code == 403
    q = client.post(f"/projects/{p['id']}/quotes", json={"tier_level": 1}, headers=owner).json()
    assert client.get(f"/projects/{p['id']}/quotes", headers=sh).status_code == 403
    assert client.post(f"/quotes/{q['id']}/accept", headers=cust).status_code == 404
    assert client.post(f"/projects/{p['id']}/quotes", json={"tier_level": 1}, headers=owner).status_code == 409
    assert client.delete(f"/quotes/{q['id']}", headers=owner).status_code == 204


def test_customer_customises_and_owner_revises(client, owner):
    p, cust = setup_project(client, owner, milestones=())
    q = client.post(f"/projects/{p['id']}/quotes", json={"tier_level": 1}, headers=owner).json()
    q = client.put(f"/quotes/{q['id']}", json=q["data"] | {"plan": PLAN, "areas": AREAS}, headers=owner).json()
    q = client.put(f"/quotes/{q['id']}", json=q["data"] | {"payment": _plan_rows(q["total_paise"])}, headers=owner).json()
    sent = client.post(f"/quotes/{q['id']}/send", headers=owner).json()
    mixer = next(x for x in sent["data"]["picks"] if x["item"] == "Shower and mixer")
    assert [o["name"] for o in mixer["alternatives"]] == ["Exposed mixer", "Concealed diverter"]  # customer can see the choices

    # customer upgrades only the bathroom mixer and the kitchen tap
    choices = [{"group": "Bathroom", "item": "Shower and mixer", "option": "Concealed diverter", "tier": 2},
               {"group": "Kitchen", "item": "Sink tap", "option": "Tap", "tier": 3}]
    assert client.post(f"/quotes/{q['id']}/changes", json={"choices": [choices[0] | {"tier": 9}]}, headers=cust).status_code == 422
    assert client.post(f"/quotes/{q['id']}/changes", json={"choices": [choices[0] | {"option": "Gold plated"}]}, headers=cust).status_code == 422
    assert client.post(f"/quotes/{q['id']}/changes", json={}, headers=cust).status_code == 422
    r = client.post(f"/quotes/{q['id']}/changes", json={"choices": choices}, headers=cust)
    assert r.status_code == 200 and r.json()["customer_choices"][0]["option"] == "Concealed diverter"
    n = next(x for x in client.get("/notifications", headers=owner).json() if x["kind"] == "quote_decided")
    assert "Shower and mixer" in n["name"]

    v2 = client.post(f"/projects/{p['id']}/quotes", json={"use_customer_choices": True}, headers=owner).json()
    picks = {x["item"]: x for x in v2["data"]["picks"]}
    alt = next(o for o in mixer["alternatives"] if o["name"] == "Concealed diverter")["variants"][1]
    assert picks["Shower and mixer"]["option"] == "Concealed diverter" and picks["Shower and mixer"]["price_paise"] == alt["price_paise"]
    assert picks["Sink tap"]["tier"] == 3 and picks["Western closet"]["tier"] == 1  # everything else unchanged
    expected = (alt["price_paise"] - mixer["standard_price_paise"]) * 4 + (picks["Sink tap"]["price_paise"] - picks["Sink tap"]["standard_price_paise"]) * 1
    assert v2["changes_paise"] == expected and v2["total_paise"] == sent["total_paise"] + expected
