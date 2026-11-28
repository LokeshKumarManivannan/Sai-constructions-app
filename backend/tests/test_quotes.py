"""Quote tiers and the quote flow: draft -> send -> changes -> v2 -> accept -> contract value + payment stages."""

from tests.helpers import add_supervisor, setup_project

AGREEMENT_AREAS = [
    {"label": "Ground floor", "len_ft": 53, "wid_ft": 17, "wid_in": 6},
    {"label": "First floor", "len_ft": 55, "wid_ft": 17, "wid_in": 6},
    {"label": "Second floor", "len_ft": 55, "wid_ft": 17, "wid_in": 6},
    {"label": "Head room", "len_ft": 18, "wid_ft": 7, "wid_in": 6},
]
AGREEMENT_FIXED = [
    {"label": "Roof slab extension 35 sq.ft × ₹600", "amount_paise": 21_000_00},
    {"label": "RCC sump 12000 L", "amount_paise": 1_75_000_00},
    {"label": "EB panel board and wiring", "amount_paise": 45_000_00},
    {"label": "Camera pipe line and wire", "amount_paise": 20_000_00},
    {"label": "Pest control", "amount_paise": 15_000_00},
    {"label": "Overhead tank 3000 L", "amount_paise": 35_000_00},
    {"label": "UPS connection", "amount_paise": 10_450_00},
]


def _tiers(client, owner):
    r = client.get("/quote-tiers", headers=owner)
    assert r.status_code == 200, r.text
    return r.json()


def test_default_tiers_seeded_from_agreement(client, owner):
    tiers = _tiers(client, owner)
    assert [t["name"] for t in tiers] == ["Tier 1 · Standard", "Tier 2 · Premium", "Tier 3 · Luxury"]
    t1 = tiers[0]
    assert t1["rate_per_sqft_paise"] == 1950_00
    titles = [s["title"] for s in t1["sections"]]
    assert "Electrical" in titles and "Plumbing and sanitary" in titles
    assert any(e["name"] == "Borewell" for e in t1["extras"])
    assert len(_tiers(client, owner)) == 3  # seeded once


def test_edit_tier_with_photo_and_link(client, owner):
    t1 = _tiers(client, owner)[0]
    f = client.post("/files", files={"file": ("ewc.png", b"\x89PNG\r\n\x1a\n" + b"0" * 64, "image/png")}, headers=owner).json()
    t1["sections"][3]["items"][1].update({"photo_file_id": f["id"], "link": "www.parryware.in/cascade"})
    t1["rate_per_sqft_paise"] = 2100_00
    r = client.put(f"/quote-tiers/{t1['id']}", json=t1, headers=owner)
    assert r.status_code == 200, r.text
    item = r.json()["sections"][3]["items"][1]
    assert item["link"] == "https://www.parryware.in/cascade" and item["photo_url"]
    assert client.put(f"/quote-tiers/{t1['id']}", json=t1 | {"sections": [{"title": "x", "items": [{"name": "y", "link": "not a url with spaces"}]}]}, headers=owner).status_code == 422


def _plan(total):
    a = total * 10 // 100
    return {"kind": "stages", "rows": [
        {"label": "Advance", "amount_paise": a, "when": "At agreement"},
        {"label": "Balance", "amount_paise": total - a, "when": "At handover"},
    ]}


def test_full_flow_matches_agreement_total(client, owner):
    p, cust = setup_project(client, owner, milestones=())
    t1 = _tiers(client, owner)[0]
    q = client.post(f"/projects/{p['id']}/quotes", json={"tier_id": t1["id"]}, headers=owner).json()
    assert q["version"] == 1 and q["status"] == "draft" and q["data"]["sections"]

    # customer cannot see a draft
    assert client.get(f"/projects/{p['id']}/quotes", headers=cust).json() == []

    data = q["data"] | {"areas": AGREEMENT_AREAS, "fixed": AGREEMENT_FIXED,
                        "phases": [{"name": "Foundation", "weeks": 5}, {"name": "Roof slabs", "weeks": 12}]}
    q = client.put(f"/quotes/{q['id']}", json=data, headers=owner).json()
    assert q["built_up_sqft"] == 2989 and q["area_paise"] == 58_28_550_00
    assert q["total_paise"] == 61_50_000_00  # exactly the agreement's total

    # plan must add up before sending
    assert client.post(f"/quotes/{q['id']}/send", headers=owner).status_code == 422
    q = client.put(f"/quotes/{q['id']}", json=q["data"] | {"payment": _plan(q["total_paise"])}, headers=owner).json()
    assert client.post(f"/quotes/{q['id']}/send", headers=owner).json()["status"] == "sent"
    assert client.put(f"/quotes/{q['id']}", json=q["data"], headers=owner).status_code == 409  # frozen once sent

    n = [x for x in client.get("/notifications", headers=cust).json() if x["kind"] == "quote_sent"]
    assert len(n) == 1 and n[0]["amount_paise"] == 61_50_000_00

    # customer asks for changes -> owner revises as v2 with a lower rate and a discount
    assert client.post(f"/quotes/{q['id']}/changes", json={"note": "Please reduce the rate"}, headers=cust).json()["status"] == "changes_requested"
    assert any(x["kind"] == "quote_decided" and x["action"] for x in client.get("/notifications", headers=owner).json())
    v2 = client.post(f"/projects/{p['id']}/quotes", json={}, headers=owner).json()
    assert v2["version"] == 2 and v2["data"]["areas"][0]["sqft"] == 928
    d2 = v2["data"] | {"rate_per_sqft_paise": 1450_00, "discount_paise": 5_20_000_00, "discount_note": "Agreed discount"}
    v2 = client.put(f"/quotes/{v2['id']}", json=d2, headers=owner).json()
    assert v2["total_paise"] == 2989 * 1450_00 + 3_21_450_00 - 5_20_000_00
    v2 = client.put(f"/quotes/{v2['id']}", json=v2["data"] | {"payment": _plan(v2["total_paise"])}, headers=owner).json()
    client.post(f"/quotes/{v2['id']}/send", headers=owner)
    versions = client.get(f"/projects/{p['id']}/quotes", headers=cust).json()
    assert [(v["version"], v["status"]) for v in versions] == [(2, "sent"), (1, "superseded")]

    # accept -> contract value and payment stages
    assert client.post(f"/quotes/{q['id']}/accept", headers=cust).status_code == 409  # old version
    assert client.post(f"/quotes/{v2['id']}/accept", headers=cust).json()["status"] == "accepted"
    proj = client.get(f"/projects/{p['id']}", headers=owner).json()
    assert proj["contract_value_paise"] == v2["total_paise"]
    ms = client.get(f"/projects/{p['id']}/milestones", headers=owner).json()
    assert [m["amount_due_paise"] for m in ms] == [r["amount_paise"] for r in v2["data"]["payment"]["rows"]]
    assert client.post(f"/projects/{p['id']}/quotes", json={}, headers=owner).status_code == 409  # accepted: use extra work


def test_access(client, owner):
    p, cust = setup_project(client, owner)
    _, sh = add_supervisor(client, owner, p["id"])
    t1 = _tiers(client, owner)[0]
    assert client.get("/quote-tiers", headers=cust).status_code == 403
    assert client.post(f"/projects/{p['id']}/quotes", json={"tier_id": t1["id"]}, headers=cust).status_code == 403
    q = client.post(f"/projects/{p['id']}/quotes", json={"tier_id": t1["id"]}, headers=owner).json()
    assert client.get(f"/projects/{p['id']}/quotes", headers=sh).status_code == 403  # no prices for supervisors
    assert client.post(f"/quotes/{q['id']}/accept", headers=cust).status_code == 404  # draft is invisible
    assert client.post(f"/projects/{p['id']}/quotes", json={"tier_id": t1["id"]}, headers=owner).status_code == 409  # one draft
    assert client.delete(f"/quotes/{q['id']}", headers=owner).status_code == 204
