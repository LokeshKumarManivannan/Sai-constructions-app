"""Customer journey status, every-2-weeks plan, and the customer signing in the app."""

from app.schemas.quotes import QuoteData
from app.services.quotes import plan_rows
from tests.helpers import setup_project
from tests.test_quotes import _draft


def _step(client, p, h):
    return client.get(f"/projects/{p['id']}/journey", headers=h).json()["step"]


def test_journey_and_sign(client, owner):
    p, cust = setup_project(client, owner, milestones=())
    assert _step(client, p, cust) == "awaiting_quote"
    q = _draft(client, owner, p)
    assert _step(client, p, cust) == "awaiting_quote"  # drafts are invisible
    client.post(f"/quotes/{q['id']}/send", headers=owner)
    assert _step(client, p, cust) == "quote_ready"
    client.post(f"/quotes/{q['id']}/changes", json={"tier_level": 2, "note": "Tier 2 please"}, headers=cust)
    assert _step(client, p, cust) == "changes_sent"
    q = client.post(f"/projects/{p['id']}/quotes", json={"use_customer_choices": True}, headers=owner).json()
    client.post(f"/quotes/{q['id']}/send", headers=owner)
    assert _step(client, p, cust) == "final_ready"
    client.post(f"/quotes/{q['id']}/accept", headers=cust)
    assert _step(client, p, cust) == "agreement_preparing"
    assert any(n["kind"] == "quote_decided" for n in client.get("/notifications", headers=owner).json())

    d = client.get(f"/projects/{p['id']}/agreement-defaults", headers=owner).json()
    a = client.post(f"/projects/{p['id']}/agreements", json=d, headers=owner).json()
    assert _step(client, p, cust) == "agreement_preparing"  # draft still with the owner
    assert client.post(f"/agreements/{a['id']}/sign", json={"name": "Kumar", "agree": True}, headers=cust).status_code in (404, 409)
    a = client.post(f"/agreements/{a['id']}/send", headers=owner).json()
    assert [s["role"] for s in a["signatures"]] == ["contractor"]
    assert _step(client, p, cust) == "sign_agreement"

    assert client.post(f"/agreements/{a['id']}/sign", json={"name": "Kumar", "agree": True}, headers=owner).status_code == 403
    assert client.post(f"/agreements/{a['id']}/sign", json={"name": "Kumar", "agree": False}, headers=cust).status_code == 422
    s = client.post(f"/agreements/{a['id']}/sign", json={"name": "Kumar R", "agree": True}, headers=cust).json()
    assert s["status"] == "signed" and [x["role"] for x in s["signatures"]] == ["contractor", "customer"]
    assert _step(client, p, cust) == "signed"
    assert client.get(f"/projects/{p['id']}", headers=owner).json()["status"] == "contract_signed"
    assert "Kumar R (customer)" in client.get(f"/verify/{a['verify_code']}").text
    assert any(n["kind"] == "agreement_signed" for n in client.get("/notifications", headers=owner).json())
    for who in (owner, cust):
        docs = client.get(f"/projects/{p['id']}/documents", headers=who).json()
        assert any(d_["doc_type"] == "signed_agreement" for d_ in docs), docs
    assert client.post(f"/agreements/{a['id']}/sign", json={"name": "Kumar R", "agree": True}, headers=cust).status_code == 409


def test_biweekly_plan(client, owner):
    p, _ = setup_project(client, owner, milestones=())
    q = _draft(client, owner, p)
    data = q["data"] | {"start_date": "2027-01-01", "payment": {"kind": "biweekly", "advance_percent": 10, "count": 6}}
    q = client.put(f"/quotes/{q['id']}", json=data, headers=owner).json()
    assert q["data"]["payment"]["kind"] == "biweekly"
    rows = plan_rows(QuoteData.model_validate(q["data"]), q["total_paise"])
    rows = [r.model_dump(mode="json") for r in rows]
    assert len(rows) == 7 and rows[1]["label"] == "Instalment 1" and rows[1]["due_date"] == "2027-01-15"
    assert rows[6]["due_date"] == "2027-03-26"
    assert sum(r["amount_paise"] for r in rows) == q["total_paise"]


def test_delete_project_with_quote_and_agreement(client, owner):
    p, cust = setup_project(client, owner, milestones=())
    q = _draft(client, owner, p)
    client.post(f"/quotes/{q['id']}/send", headers=owner)
    d = client.get(f"/projects/{p['id']}/agreement-defaults", headers=owner).json()
    client.post(f"/projects/{p['id']}/agreements", json=d, headers=owner)
    assert client.delete(f"/projects/{p['id']}", headers=owner).status_code == 204
    assert client.get(f"/projects/{p['id']}", headers=owner).status_code == 404


def test_signed_agreement_keeps_project(client, owner):
    p, cust = setup_project(client, owner, milestones=())
    q = _draft(client, owner, p)
    data = q["data"] | {"final": True}
    client.put(f"/quotes/{q['id']}", json=data, headers=owner)
    client.post(f"/quotes/{q['id']}/send", headers=owner)
    client.post(f"/quotes/{q['id']}/accept", headers=cust)
    d = client.get(f"/projects/{p['id']}/agreement-defaults", headers=owner).json()
    a = client.post(f"/projects/{p['id']}/agreements", json=d, headers=owner).json()
    client.post(f"/agreements/{a['id']}/send", headers=owner)
    assert client.post(f"/agreements/{a['id']}/sign", json={"name": "Kumar", "agree": True}, headers=cust).status_code == 200
    assert client.delete(f"/projects/{p['id']}", headers=owner).status_code == 409
    assert client.get(f"/projects/{p['id']}", headers=owner).json()["has_money"] is True
