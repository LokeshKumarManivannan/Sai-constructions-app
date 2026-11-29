"""Agreement from the accepted quote: prepare PDF -> send -> verify page; customer sees it."""

from tests.helpers import setup_project
from tests.test_quotes import AREAS, PLAN, _plan_rows


def _accepted(client, owner):
    p, cust = setup_project(client, owner, milestones=())
    q = client.post(f"/projects/{p['id']}/quotes", json={"tier_level": 1}, headers=owner).json()
    q = client.put(f"/quotes/{q['id']}", json=q["data"] | {"plan": PLAN, "areas": AREAS}, headers=owner).json()
    q = client.put(f"/quotes/{q['id']}", json=q["data"] | {"payment": _plan_rows(q["total_paise"])}, headers=owner).json()
    client.post(f"/quotes/{q['id']}/send", headers=owner)
    return p, cust, q


def test_needs_accepted_quote(client, owner):
    p, cust, q = _accepted(client, owner)
    d = client.get(f"/projects/{p['id']}/agreement-defaults", headers=owner).json()
    assert client.post(f"/projects/{p['id']}/agreements", json=d, headers=owner).status_code == 409  # sent, not accepted
    client.post(f"/quotes/{q['id']}/accept", headers=cust)
    assert client.post(f"/projects/{p['id']}/agreements", json=d, headers=owner).status_code == 201


def test_prepare_send_verify(client, owner):
    p, cust, q = _accepted(client, owner)
    client.post(f"/quotes/{q['id']}/accept", headers=cust)
    d = client.get(f"/projects/{p['id']}/agreement-defaults", headers=owner).json()
    assert d["owner"]["name"] and len(d["terms"]) >= 5
    d["contractor"] |= {"name": "R. Manivannan", "relation": "S/o R. Ramasamy", "age": 58, "address": "Chennai"}
    d["owner"] |= {"relation": "S/o K. Murugesan", "age": 45}
    a = client.post(f"/projects/{p['id']}/agreements", json=d, headers=owner).json()
    assert a["number"].startswith("SC-") and a["status"] == "draft" and len(a["fingerprint"]) == 64 and a["pdf_url"]
    pdf = client.get(a["pdf_url"].split("8000", 1)[-1] if "8000" in a["pdf_url"] else a["pdf_url"]).content
    assert pdf[:4] == b"%PDF"

    # draft is hidden from the customer; remaking keeps the number
    assert client.get(f"/projects/{p['id']}/agreements", headers=cust).json() == []
    a2 = client.post(f"/projects/{p['id']}/agreements", json=d | {"place": "Chennai 600107"}, headers=owner).json()
    assert a2["id"] == a["id"] and a2["number"] == a["number"]

    assert client.get(f"/verify/{a['verify_code']}").text.count("Draft") >= 1
    s = client.post(f"/agreements/{a['id']}/send", headers=owner).json()
    assert s["status"] == "ready"
    assert [x["number"] for x in client.get(f"/projects/{p['id']}/agreements", headers=cust).json()] == [a["number"]]
    assert any(n["kind"] == "agreement_ready" for n in client.get("/notifications", headers=cust).json())
    page = client.get(f"/verify/{a['verify_code']}").text
    assert "Sent for signing" in page and a["number"] in page and a2["fingerprint"][:16].upper() in page
    assert client.post(f"/projects/{p['id']}/agreements", json=d, headers=owner).status_code == 409  # frozen once sent

    # cancel -> a new one can be made, the old QR says cancelled
    client.post(f"/agreements/{a['id']}/void", headers=owner)
    assert "Cancelled" in client.get(f"/verify/{a['verify_code']}").text
    b = client.post(f"/projects/{p['id']}/agreements", json=d, headers=owner).json()
    assert b["number"] != a["number"]
    assert client.get("/verify/nonsense").status_code == 404


def test_access(client, owner):
    p, cust, q = _accepted(client, owner)
    client.post(f"/quotes/{q['id']}/accept", headers=cust)
    d = client.get(f"/projects/{p['id']}/agreement-defaults", headers=owner).json()
    assert client.post(f"/projects/{p['id']}/agreements", json=d, headers=cust).status_code == 403
    assert client.get(f"/projects/{p['id']}/agreement-defaults", headers=cust).status_code == 403
