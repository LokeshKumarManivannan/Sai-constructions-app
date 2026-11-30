from sqlalchemy import delete

from app.db import SessionLocal
from app.models import Document
from tests.helpers import setup_project
from tests.test_quotes import _draft


def _send(client, owner, p):
    q = _draft(client, owner, p)
    client.post(f"/quotes/{q['id']}/send", headers=owner)
    return client.get(f"/projects/{p['id']}/quotes", headers=owner).json()[0]


def test_customer_finalises_with_changes(client, owner):
    p, cust = setup_project(client, owner, milestones=())
    q = _send(client, owner, p)
    tap = next(pk for pk in q["data"]["picks"] if pk.get("tiered") and pk.get("alternatives"))
    choice = {"group": tap["group"], "item": tap["item"], "option": tap["alternatives"][0]["name"], "tier": 3, "add": True}
    r = client.post(f"/quotes/{q['id']}/finalise", json={"tier_level": 2, "choices": [choice], "note": "ok"}, headers=cust)
    assert r.status_code == 200, r.text
    f = r.json()
    assert f["version"] == q["version"] + 1 and f["status"] == "accepted" and f["data"]["final"] and f["data"]["tier_level"] == 2
    picked = next(pk for pk in f["data"]["picks"] if pk["item"] == tap["item"] and pk["group"] == tap["group"])
    assert picked["tier"] == 3
    allq = client.get(f"/projects/{p['id']}/quotes", headers=owner).json()
    assert [x["status"] for x in allq] == ["accepted", "superseded"]
    assert client.get(f"/projects/{p['id']}", headers=owner).json()["contract_value_paise"] == f["total_paise"]
    assert client.get(f"/projects/{p['id']}/journey", headers=cust).json()["step"] == "agreement_preparing"
    n = [x for x in client.get("/notifications", headers=owner).json() if x["kind"] == "quote_decided"]
    assert n and n[0]["status"] == "accepted"
    assert client.post(f"/quotes/{f['id']}/finalise", json={}, headers=cust).status_code == 409
    assert client.post(f"/quotes/{f['id']}/finalise", json={}, headers=owner).status_code == 403


def test_customer_finalises_as_is(client, owner):
    p, cust = setup_project(client, owner, milestones=())
    q = _send(client, owner, p)
    f = client.post(f"/quotes/{q['id']}/finalise", json={}, headers=cust).json()
    assert f["status"] == "accepted" and f["data"]["final"] and f["total_paise"] == q["total_paise"]


def test_signed_copy_backfilled(client, owner):
    p, cust = setup_project(client, owner, milestones=())
    q = _send(client, owner, p)
    client.post(f"/quotes/{q['id']}/finalise", json={}, headers=cust)
    d = client.get(f"/projects/{p['id']}/agreement-defaults", headers=owner).json()
    a = client.post(f"/projects/{p['id']}/agreements", json=d, headers=owner).json()
    client.post(f"/agreements/{a['id']}/send", headers=owner)
    client.post(f"/agreements/{a['id']}/sign", json={"name": "Kumar", "agree": True}, headers=cust)
    with SessionLocal() as db:  # as if signed before signed copies were filed
        db.execute(delete(Document).where(Document.doc_type == "signed_agreement"))
        db.commit()
    docs = client.get(f"/projects/{p['id']}/documents", headers=cust).json()
    assert [x["doc_type"] for x in docs].count("signed_agreement") == 1
    docs = client.get(f"/projects/{p['id']}/documents", headers=owner).json()
    assert [x["doc_type"] for x in docs].count("signed_agreement") == 1
