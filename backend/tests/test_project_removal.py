from tests.helpers import setup_project
from tests.test_books import payee


def test_delete_empty_project(client, owner):
    c = client.post("/customers", json={"name": "Mistake", "phone": "9876500031"}, headers=owner).json()
    p = client.post("/projects", json={"customer_id": c["id"], "name": "Typo house", "site_address": "x", "contract_value_paise": 100}, headers=owner).json()
    client.post(f"/projects/{p['id']}/invites", json={}, headers=owner)
    client.put(f"/projects/{p['id']}/trades/civil", json={"state": "ongoing"}, headers=owner)
    client.post(f"/projects/{p['id']}/milestones", json={"name": "Foundation", "amount_due_paise": 100}, headers=owner)
    assert client.get(f"/projects/{p['id']}", headers=owner).json()["has_money"] is False
    assert client.delete(f"/projects/{p['id']}", headers=owner).status_code == 204
    assert client.get(f"/projects/{p['id']}", headers=owner).status_code == 404
    assert all(x["id"] != p["id"] for x in client.get("/projects", headers=owner).json())


def test_project_with_money_archives_not_deletes(client, owner):
    p, cust = setup_project(client, owner)
    ramesh = payee(client, owner)
    client.post("/expenses", json={"payee_id": ramesh["id"], "amount_paise": 500_00, "mode": "upi", "paid_on": "2026-11-20", "project_id": p["id"]}, headers=owner)
    assert client.get(f"/projects/{p['id']}", headers=owner).json()["has_money"] is True
    assert client.delete(f"/projects/{p['id']}", headers=cust).status_code == 403
    r = client.delete(f"/projects/{p['id']}", headers=owner)
    assert r.status_code == 409 and "Archive" in r.json()["detail"]
    a = client.post(f"/projects/{p['id']}/archive", headers=owner).json()
    assert a["archived_at"] is not None
    assert [x["id"] for x in client.get("/projects", headers=owner).json()] == []
    assert [x["id"] for x in client.get("/projects?archived=true", headers=owner).json()] == [p["id"]]
    # The money stays in the books and the customer still sees their project.
    assert client.get("/books/summary", headers=owner).json()["sites"][0]["spent_paise"] == 500_00
    assert [x["id"] for x in client.get("/projects", headers=cust).json()] == [p["id"]]
    client.post(f"/projects/{p['id']}/unarchive", headers=owner)
    assert [x["id"] for x in client.get("/projects", headers=owner).json()] == [p["id"]]
