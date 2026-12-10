"""Staff's own assistant conversations and the administrator's view of all conversations."""

from __future__ import annotations

from fastapi.testclient import TestClient

from darijacare.api.service import STAFF_NO_ESCALATION
from tests.api.conftest import auth, chat


def test_staff_conversations_are_kept_and_never_escalated(
    client: TestClient, staff: dict[str, str]
) -> None:
    opened = client.post("/staff/me/sessions", headers=auth(staff["conseiller1"]))
    assert opened.status_code == 201
    token, sid = opened.json()["session_token"], opened.json()["session_id"]
    out = chat(client, "tsre9 lia tilifon", token)  # escalated for a customer
    assert out["done"]["escalation"] is None
    assert STAFF_NO_ESCALATION in out["reply"]
    human = client.post(
        "/chat", json={"text": "bghit conseiller", "request_human": True}, headers=auth(token)
    )
    assert human.status_code == 200 and "event: done" in human.text
    assert client.get("/escalades", headers=auth(staff["admin1"])).json() == []

    mine = client.get("/staff/me/conversations", headers=auth(staff["conseiller1"])).json()
    assert [c["session_id"] for c in mine] == [sid]
    assert mine[0]["owner"] == "conseiller1" and mine[0]["owner_kind"] == "personnel"
    assert mine[0]["messages"] == 2
    # each staff account only sees its own conversations
    assert client.get("/staff/me/conversations", headers=auth(staff["admin1"])).json() == []
    other = client.post(f"/staff/me/conversations/{sid}/session", headers=auth(staff["admin1"]))
    assert other.status_code == 404
    again = client.post(
        f"/staff/me/conversations/{sid}/session", headers=auth(staff["conseiller1"])
    )
    assert again.status_code == 200 and again.json()["session_id"] == sid


def test_admin_reads_customer_and_anonymous_conversations(
    client: TestClient, staff: dict[str, str]
) -> None:
    account = client.post(
        "/clients/register", json={"username": "client.vue", "password": "motdepasse1"}
    ).json()["access_token"]
    owned = client.post("/clients/me/sessions", headers=auth(account)).json()
    chat(client, "kifach nchouf solde dyali", owned["session_token"])
    anonymous = chat(client, "tsre9 lia tilifon")
    staff_session = client.post("/staff/me/sessions", headers=auth(staff["admin1"])).json()
    chat(client, "solde", staff_session["session_token"])

    clients = client.get("/admin/conversations?scope=clients", headers=auth(staff["admin1"]))
    assert [(c["owner"], c["owner_kind"]) for c in clients.json()] == [("client.vue", "client")]
    anon = client.get("/admin/conversations?scope=anonymes", headers=auth(staff["admin1"])).json()
    assert len(anon) == 1 and anon[0]["owner_kind"] == "anonyme"
    assert anon[0]["case_number"] == anonymous["done"]["escalation"]["case_number"]
    assert anon[0]["escalation_status"] == "nouveau"
    bad = client.get("/admin/conversations?scope=tout", headers=auth(staff["admin1"]))
    assert bad.status_code == 422

    sid = anonymous["session"]["session_id"]
    detail = client.get(f"/admin/conversations/{sid}", headers=auth(staff["admin1"])).json()
    assert detail["summary"]["messages"] == 1 and len(detail["messages"]) == 1
    assert detail["thread"]["case"]["status"] == "nouveau" and detail["thread"]["messages"] == []
    missing = client.get("/admin/conversations/inconnue", headers=auth(staff["admin1"]))
    assert missing.status_code == 404
