"""Customer accounts: creation, login and the account's own conversations.

A customer creates an account (``POST /clients/register``) and logs in
(``POST /clients/login``). The account token never reads messages directly: it lists the
account's conversations and issues a **session token** for one of them (or for a new
one); the chat, the history and the feedback then work exactly as for any session. An
account only ever sees its own conversations.
"""

from __future__ import annotations

import logging
from datetime import timedelta

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from darijacare.api.deps import AppState, get_db, get_state, rate_limit, require_client
from darijacare.api.models import Client, Conversation, Message
from darijacare.api.routes_public import open_session, session_token
from darijacare.api.schemas import (
    ClientIn,
    ClientLoginIn,
    ClientOut,
    ClientTokenOut,
    ConversationSummary,
    SessionOut,
)
from darijacare.api.security import (
    ACCOUNT,
    CLIENT_ROLE,
    DUMMY_HASH,
    create_token,
    hash_password,
    verify_password,
)

log = logging.getLogger("darijacare.api.clients")
router = APIRouter(prefix="/clients", tags=["comptes clients"])
register_limit = Depends(rate_limit("register", "rate_limit_register_per_minute"))
login_limit = Depends(rate_limit("login", "rate_limit_login_per_minute"))
PREVIEW_CHARS = 80


def account_token(state: AppState, client: Client) -> ClientTokenOut:
    ttl = timedelta(hours=state.settings.client_ttl_hours)
    token = create_token(
        state.jwt_key, subject=str(client.id), role=CLIENT_ROLE, kind=ACCOUNT, ttl=ttl
    )
    return ClientTokenOut(
        access_token=token, expires_in=int(ttl.total_seconds()), username=client.username
    )


@router.post(
    "/register",
    response_model=ClientTokenOut,
    status_code=status.HTTP_201_CREATED,
    dependencies=[register_limit],
)
def register(
    body: ClientIn, db: Session = Depends(get_db), state: AppState = Depends(get_state)
) -> ClientTokenOut:
    """Create a customer account (Argon2id hash) and log it in."""
    if db.scalar(select(Client).where(Client.username == body.username)):
        raise HTTPException(status.HTTP_409_CONFLICT, "Identifiant déjà utilisé.")
    client = Client(username=body.username, password_hash=hash_password(body.password))
    db.add(client)
    try:
        db.commit()
    except IntegrityError:  # same username registered at the same moment
        db.rollback()
        raise HTTPException(status.HTTP_409_CONFLICT, "Identifiant déjà utilisé.") from None
    log.info("compte client créé", extra={"action": "creation_compte_client"})
    return account_token(state, client)


@router.post("/login", response_model=ClientTokenOut, dependencies=[login_limit])
def login(
    body: ClientLoginIn, db: Session = Depends(get_db), state: AppState = Depends(get_state)
) -> ClientTokenOut:
    """Customer login (same timing whether the account exists or not)."""
    client = db.scalar(select(Client).where(Client.username == body.username))
    valid = verify_password(client.password_hash if client else DUMMY_HASH, body.password)
    if client is None or not valid or not client.active:
        log.warning("connexion client refusée", extra={"action": "connexion_client_refusee"})
        raise HTTPException(
            status.HTTP_401_UNAUTHORIZED,
            "Identifiants invalides.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    return account_token(state, client)


@router.get("/me", response_model=ClientOut)
def me(client: Client = Depends(require_client)) -> ClientOut:
    """The connected customer account."""
    return ClientOut.model_validate(client)


@router.get("/me/conversations", response_model=list[ConversationSummary])
def conversations(
    client: Client = Depends(require_client), db: Session = Depends(get_db)
) -> list[ConversationSummary]:
    """The account's conversations, most recent first."""
    stats = (
        select(
            Message.conversation_id,
            func.count().label("n"),
            func.max(Message.created_at).label("last_at"),
            func.min(Message.turn).label("first_turn"),
        )
        .group_by(Message.conversation_id)
        .subquery()
    )
    first = (
        select(Message.conversation_id, Message.text)
        .join(
            stats,
            (Message.conversation_id == stats.c.conversation_id)
            & (Message.turn == stats.c.first_turn),
        )
        .subquery()
    )
    rows = db.execute(
        select(Conversation, stats.c.n, stats.c.last_at, first.c.text)
        .outerjoin(stats, stats.c.conversation_id == Conversation.id)
        .outerjoin(first, first.c.conversation_id == Conversation.id)
        .where(Conversation.client_id == client.id)
        .order_by(func.coalesce(stats.c.last_at, Conversation.created_at).desc())
    ).all()
    return [
        ConversationSummary(
            session_id=c.session_id,
            created_at=c.created_at,
            status=c.status,
            messages=int(n or 0),
            preview=(text or "")[:PREVIEW_CHARS],
            last_at=last_at,
        )
        for c, n, last_at, text in rows
    ]


@router.post("/me/sessions", response_model=SessionOut, status_code=status.HTTP_201_CREATED)
def new_conversation(
    client: Client = Depends(require_client),
    db: Session = Depends(get_db),
    state: AppState = Depends(get_state),
) -> SessionOut:
    """Open a new conversation kept with the account."""
    _, out = open_session(db, state, client.id)
    db.commit()
    return out


@router.post("/me/conversations/{session_id}/session", response_model=SessionOut)
def resume(
    session_id: str,
    client: Client = Depends(require_client),
    db: Session = Depends(get_db),
    state: AppState = Depends(get_state),
) -> SessionOut:
    """A session token for one of the account's own conversations (to read or continue it)."""
    conversation = db.scalar(
        select(Conversation).where(
            Conversation.session_id == session_id, Conversation.client_id == client.id
        )
    )
    if conversation is None:
        # Same answer for "unknown" and "someone else's": no probing of other accounts.
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Conversation introuvable.")
    return session_token(state, conversation.session_id)
