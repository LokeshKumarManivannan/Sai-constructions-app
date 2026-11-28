"""Supervisor asks for petty cash; owner gives (recording the advance) or declines."""

from tests.conftest import login
from tests.helpers import add_supervisor, setup_project


def _ask(client, sh, pid, rupees=5000, reason="Cement for slab"):
    return client.post("/money-requests", json={"project_id": pid, "amount_paise": rupees * 100, "reason": reason}, headers=sh)


def test_ask_notify_give_and_confirm(client, owner):
    p, _ = setup_project(client, owner)
    sup, sh = add_supervisor(client, owner, p["id"])
    r = _ask(client, sh, p["id"])
    assert r.status_code == 201, r.text
    rid = r.json()["id"]

    n = [x for x in client.get("/notifications", headers=owner).json() if x["kind"] == "money_request"]
    assert len(n) == 1 and n[0]["action"] and n[0]["amount_paise"] == 500000 and n[0]["by"] == "Murugan"
    [pending] = client.get("/money-requests", headers=owner).json()
    assert pending["project_name"] == "Ravi house" and pending["supervisor_name"] == "Murugan"

    g = client.post(f"/money-requests/{rid}/give", json={"mode": "upi", "amount_paise": 400000, "bank_txn_id": "431455667788"}, headers=owner)
    assert g.status_code == 200, g.text
    assert g.json()["status"] == "given" and g.json()["given_paise"] == 400000

    # it is now petty cash with the supervisor, on that site, waiting for "Yes, I received this"
    money = client.get("/me/money", headers=sh).json()
    assert money["advance"]["given_paise"] == 400000
    [e] = money["received"]
    assert e["project_id"] == p["id"] and e["category"] == "advance" and e["recipient_confirmed_at"] is None
    assert client.post(f"/expenses/{e['id']}/acknowledge", headers=sh).status_code == 200

    assert client.get("/money-requests", headers=owner).json() == []
    assert not [x for x in client.get("/notifications", headers=owner).json() if x["kind"] == "money_request"]
    # cannot give twice
    assert client.post(f"/money-requests/{rid}/give", json={"mode": "cash"}, headers=owner).status_code == 409
    assert client.get("/me/money-requests", headers=sh).json()[0]["status"] == "given"


def test_decline_and_cancel(client, owner):
    p, _ = setup_project(client, owner)
    _, sh = add_supervisor(client, owner, p["id"])
    a = _ask(client, sh, p["id"]).json()["id"]
    b = _ask(client, sh, p["id"], 300).json()["id"]
    d = client.post(f"/money-requests/{a}/decline", json={"note": "Already gave on Monday"}, headers=owner).json()
    assert d["status"] == "declined" and d["decline_note"] == "Already gave on Monday"
    assert client.post(f"/money-requests/{b}/cancel", headers=sh).json()["status"] == "cancelled"
    assert client.get("/me/money", headers=sh).json()["advance"]["given_paise"] == 0


def test_only_own_sites_and_roles(client, owner):
    p, cust = setup_project(client, owner)
    _, sh = add_supervisor(client, owner, p["id"])
    other = client.post("/projects", json={"customer_id": p["customer_id"], "name": "Other", "contract_value_paise": 100}, headers=owner).json()
    assert _ask(client, sh, other["id"]).status_code in (403, 404)
    assert _ask(client, cust, p["id"]).status_code == 403
    rid = _ask(client, sh, p["id"]).json()["id"]
    assert client.post(f"/money-requests/{rid}/give", json={"mode": "cash"}, headers=sh).status_code == 403
    # another supervisor cannot cancel it
    _, sh2 = add_supervisor(client, owner, p["id"], trade="electrical", phone="9876500009", name="Kumar")
    assert client.post(f"/money-requests/{rid}/cancel", headers=sh2).status_code == 404
    login(client, "9876500009")
