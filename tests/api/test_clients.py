"""Customer accounts: creation, login, and each account seeing only its own conversations."""

from __future__ import annotations

from typing import Any

from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.engine import Engine
from sqlalchemy.orm import Session

from darijacare.api.models import Client, Conversation
from darijacare.api.security import ACCOUNT, decode_token
from darijacare.pipeline import DarijaCareAssistant
from tests.api.conftest import TEST_JWT_KEY, auth, chat, make_settings, start

PASSWORD = "motdepasse-client"


def register(client: TestClient, username: str) -> str:
    r = client.post("/clients/register", json={"username": username, "password": PASSWORD})
    assert r.status_code == 201, r.text
    body: dict[str, Any] = r.json()
    assert body["username"] == username
    return str(body["access_token"])


def open_conversation(client: TestClient, account: str) -> dict[str, Any]:
    r = client.post("/clients/me/sessions", headers=auth(account))
    assert r.status_code == 201, r.text
    out: dict[str, Any] = r.json()
    return out


def test_register_login_and_me(client: TestClient, engine: Engine) -> None:
    token = register(client, "salma")
    assert decode_token(TEST_JWT_KEY, token).kind == ACCOUNT
    with Session(engine) as db:
        row = db.scalar(select(Client).where(Client.username == "salma"))
        assert row is not None and row.password_hash.startswith("$argon2id$")
    again = client.post("/clients/register", json={"username": "salma", "password": PASSWORD})
    assert again.status_code == 409
    short = client.post("/clients/register", json={"username": "ab", "password": "court"})
    assert short.status_code == 422
    login = client.post("/clients/login", json={"username": "salma", "password": PASSWORD})
    assert login.status_code == 200
    wrong = client.post("/clients/login", json={"username": "salma", "password": "faux-faux"})
    unknown = client.post("/clients/login", json={"username": "personne", "password": PASSWORD})
    assert wrong.status_code == unknown.status_code == 401
    assert wrong.json() == unknown.json()
    me = client.get("/clients/me", headers=auth(login.json()["access_token"])).json()
    assert me["username"] == "salma"
    # a customer account is not staff, and a customer cannot log in as staff
    assert client.get("/auth/me", headers=auth(token)).status_code == 403
    staff_login = client.post("/auth/login", json={"username": "salma", "password": PASSWORD})
    assert staff_login.status_code == 401


def test_conversations_are_kept_per_account(client: TestClient, engine: Engine) -> None:
    salma, karim = register(client, "salma"), register(client, "karim")
    first = open_conversation(client, salma)
    chat(client, "kifach nchouf solde dyali", first["session_token"])
    chat(client, "w ch7al b9a lia", first["session_token"])
    second = open_conversation(client, salma)
    chat(client, "internet ma khdamach", second["session_token"])
    other = open_conversation(client, karim)
    chat(client, "bghit nbdel l'offre", other["session_token"])
    chat(client, "salam")  # without an account: not attached to anybody

    mine = client.get("/clients/me/conversations", headers=auth(salma)).json()
    assert [c["session_id"] for c in mine] == [second["session_id"], first["session_id"]]
    assert mine[1]["messages"] == 2 and mine[1]["preview"] == "kifach nchouf solde dyali"
    theirs = client.get("/clients/me/conversations", headers=auth(karim)).json()
    assert [c["session_id"] for c in theirs] == [other["session_id"]]

    # resuming gives a session token that reads the stored history
    resumed = client.post(
        f"/clients/me/conversations/{first['session_id']}/session", headers=auth(salma)
    )
    assert resumed.status_code == 200
    history = client.get(
        f"/sessions/{first['session_id']}/messages",
        headers=auth(resumed.json()["session_token"]),
    ).json()
    assert [m["text"] for m in history["items"]] == ["kifach nchouf solde dyali", "w ch7al b9a lia"]
    # another account cannot open it (same answer as an unknown conversation)
    stolen = client.post(
        f"/clients/me/conversations/{first['session_id']}/session", headers=auth(karim)
    )
    unknown = client.post("/clients/me/conversations/inconnue/session", headers=auth(karim))
    assert stolen.status_code == unknown.status_code == 404
    # an account token is not a session token
    assert (
        client.get(f"/sessions/{first['session_id']}/messages", headers=auth(salma)).status_code
        == 403
    )

    # a new session from « Nouvelle session » stays with the account
    reset = client.post(
        f"/sessions/{second['session_id']}/reset", headers=auth(second["session_token"])
    ).json()
    with Session(engine) as db:
        row = db.scalar(select(Conversation).where(Conversation.session_id == reset["session_id"]))
        owner = db.scalar(select(Client).where(Client.username == "salma"))
        assert row is not None and owner is not None and row.client_id == owner.id


def test_admin_lists_accounts_without_messages(client: TestClient, staff: dict[str, str]) -> None:
    salma = register(client, "salma")
    chat(client, "kifach nchouf solde dyali", open_conversation(client, salma)["session_token"])
    rows = client.get("/admin/clients", headers=auth(staff["admin1"])).json()
    assert [(r["username"], r["conversations"]) for r in rows] == [("salma", 1)]
    assert "password_hash" not in rows[0]


def test_deactivated_account_is_refused(client: TestClient, engine: Engine) -> None:
    token = register(client, "salma")
    with Session(engine) as db:
        row = db.scalar(select(Client).where(Client.username == "salma"))
        assert row is not None
        row.active = False
        db.commit()
    assert client.get("/clients/me", headers=auth(token)).status_code == 401
    login = client.post("/clients/login", json={"username": "salma", "password": PASSWORD})
    assert login.status_code == 401


def test_account_creation_is_rate_limited(engine: Engine, assistant: DarijaCareAssistant) -> None:
    with start(make_settings(rate_limit_register_per_minute=2), engine, assistant) as c:
        codes = [
            c.post(
                "/clients/register", json={"username": f"client{i}", "password": PASSWORD}
            ).status_code
            for i in range(3)
        ]
    assert codes == [201, 201, 429]
