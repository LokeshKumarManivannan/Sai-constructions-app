"""Owner edits and removes supervisors; removal keeps history and stops access."""

from tests.conftest import login
from tests.helpers import SUPERVISOR_PHONE, add_supervisor, setup_project


def test_create_with_role_and_id(client, owner):
    r = client.post(
        "/supervisors",
        json={"phone": SUPERVISOR_PHONE, "full_name": "Murugan", "work_role": "mason", "id_type": "aadhaar", "id_number": "1234 5678 9012"},
        headers=owner,
    )
    assert r.status_code == 201, r.text
    assert r.json().items() >= {"work_role": "mason", "id_type": "aadhaar", "id_number": "123456789012"}.items()
    [s] = client.get("/supervisors", headers=owner).json()
    assert s["work_role"] == "mason" and s["login_link"].endswith("/login")


def test_bad_ids_rejected(client, owner):
    base = {"phone": SUPERVISOR_PHONE, "full_name": "Murugan"}
    assert client.post("/supervisors", json=base | {"id_type": "aadhaar", "id_number": "1234"}, headers=owner).status_code == 422
    assert client.post("/supervisors", json=base | {"id_type": "pan", "id_number": "12345"}, headers=owner).status_code == 422
    assert client.post("/supervisors", json=base | {"id_number": "ABCDE1234F"}, headers=owner).status_code == 422
    r = client.post("/supervisors", json=base | {"id_type": "pan", "id_number": "abcde1234f"}, headers=owner)
    assert r.json()["id_number"] == "ABCDE1234F"


def test_edit_name_phone_role_id(client, owner):
    p, _ = setup_project(client, owner)
    sup, _ = add_supervisor(client, owner, p["id"])
    r = client.patch(
        f"/supervisors/{sup['id']}",
        json={"full_name": "Murugan K", "phone": "9876500044", "work_role": "electrician", "id_type": "licence", "id_number": "TN01 2020 0001234"},
        headers=owner,
    )
    assert r.status_code == 200, r.text
    assert r.json()["phone"] == "+919876500044" and r.json()["id_number"] == "TN0120200001234"
    login(client, "9876500044")  # logs in with the new number
    # clearing the ID
    assert client.patch(f"/supervisors/{sup['id']}", json={"id_number": ""}, headers=owner).json()["id_type"] is None


def test_edit_phone_taken(client, owner):
    p, _ = setup_project(client, owner)  # customer is 9876500002
    sup, _ = add_supervisor(client, owner, p["id"])
    assert client.patch(f"/supervisors/{sup['id']}", json={"phone": "9876500002"}, headers=owner).status_code == 409


def test_remove_stops_access_and_readd(client, owner):
    p, _ = setup_project(client, owner)
    sup, sh = add_supervisor(client, owner, p["id"])
    assert client.delete(f"/supervisors/{sup['id']}", headers=owner).status_code == 204
    assert client.get("/supervisors", headers=owner).json() == []
    assert client.get(f"/projects/{p['id']}/assignments", headers=owner).json() == []
    assert client.get("/projects", headers=sh).status_code == 401  # old login no longer works
    assert client.post("/auth/otp/request", json={"phone": SUPERVISOR_PHONE}).json().get("dev_code") is None
    # adding the same number again brings the same person back
    r = client.post("/supervisors", json={"phone": SUPERVISOR_PHONE, "full_name": "Murugan"}, headers=owner)
    assert r.status_code == 201 and r.json()["id"] == sup["id"]


def test_only_owner(client, owner):
    p, cust = setup_project(client, owner)
    sup, sh = add_supervisor(client, owner, p["id"])
    assert client.patch(f"/supervisors/{sup['id']}", json={"full_name": "x"}, headers=sh).status_code == 403
    assert client.delete(f"/supervisors/{sup['id']}", headers=cust).status_code == 403
