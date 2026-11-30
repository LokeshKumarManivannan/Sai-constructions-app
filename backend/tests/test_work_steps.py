from tests.helpers import setup_project


def test_step_moves_project_to_in_progress(client, owner):
    p, cust = setup_project(client, owner, milestones=())
    client.patch(f"/projects/{p['id']}", json={"status": "contract_signed"}, headers=owner)
    rows = client.put(f"/projects/{p['id']}/trades/civil", json={"step": "foundation"}, headers=owner).json()
    civil = rows[0]
    assert civil["state"] == "ongoing" and civil["step"] == "foundation" and civil["steps"][0] == "marking"
    assert client.get(f"/projects/{p['id']}", headers=cust).json()["status"] == "in_progress"
    assert client.get(f"/projects/{p['id']}/trades", headers=cust).json()[0]["step"] == "foundation"
    rows = client.put(f"/projects/{p['id']}/trades/plumbing", json={"state": "ongoing"}, headers=owner).json()
    assert rows[1]["step"] == "pipes_concealed"  # no step picked: the first one
    rows = client.put(f"/projects/{p['id']}/trades/civil", json={"state": "done"}, headers=owner).json()
    assert rows[0]["state"] == "done" and rows[0]["step"] is None
    assert client.put(f"/projects/{p['id']}/trades/civil", json={"step": "nope"}, headers=owner).status_code == 422
    assert client.put(f"/projects/{p['id']}/trades/civil", json={}, headers=owner).status_code == 422


def test_quote_project_stays_quote(client, owner):
    p, _ = setup_project(client, owner, milestones=())
    client.patch(f"/projects/{p['id']}", json={"status": "quote"}, headers=owner)
    client.put(f"/projects/{p['id']}/trades/civil", json={"state": "ongoing"}, headers=owner)
    assert client.get(f"/projects/{p['id']}", headers=owner).json()["status"] == "quote"
