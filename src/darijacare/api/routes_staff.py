"""Staff routes: login, advisor requests, analytics, administration, staff conversations.

Two staff roles:

* **conseiller** (advisor): receives the requests to talk to an advisor, takes a case,
  writes to the customer (``POST /escalades/{id}/echanges``) and closes the case;
* **admin**: follows the requests and the advisors' answers (read only), reads the
  dashboard and every conversation, manages the knowledge base, the models and the
  accounts. Administrators create the advisor accounts (``POST /admin/users``).

Both roles also have their own assistant conversations (``/staff/me/...``): they are
never escalated. There is no staff self-registration; customers create their own
accounts (``routes_clients``).

Thresholds and the decision policy are changed in ``configs/decision.yaml`` (versioned,
identified by its hash on every message), not through the API.
"""

from __future__ import annotations

import logging
import uuid
from datetime import timedelta
from typing import Any, Literal

import numpy as np
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from darijacare.api.conversations import advisor_thread, exchange_out, summaries, summary
from darijacare.api.deps import AppState, get_db, get_state, rate_limit, require_staff
from darijacare.api.models import (
    ESCALATION_STATUSES,
    ROLES,
    Client,
    ConfigDecision,
    Conversation,
    EchangeConseiller,
    Escalade,
    ExecutionEvaluation,
    Feedback,
    FicheKB,
    Message,
    ModeleNLU,
    Utilisateur,
    utcnow,
)
from darijacare.api.routes_public import open_session, session_token
from darijacare.api.schemas import (
    ClientAdminOut,
    ConversationDetail,
    ConversationSummary,
    EscalationDetail,
    EscalationOut,
    EscalationUpdate,
    ExchangeIn,
    ExchangeOut,
    LoginIn,
    MessageOut,
    SessionOut,
    TokenOut,
    UserIn,
    UserOut,
)
from darijacare.api.security import (
    DUMMY_HASH,
    STAFF,
    create_token,
    hash_password,
    verify_password,
)

log = logging.getLogger("darijacare.api.staff")
router = APIRouter()

ADMIN = require_staff("admin")
ADVISOR = require_staff("conseiller")
STAFF_ANY = require_staff(*ROLES)
login_limit = Depends(rate_limit("login", "rate_limit_login_per_minute"))


# --- authentication ------------------------------------------------------------------


@router.post("/auth/login", response_model=TokenOut, dependencies=[login_limit], tags=["auth"])
def login(
    body: LoginIn, db: Session = Depends(get_db), state: AppState = Depends(get_state)
) -> TokenOut:
    """Staff login (administrator or advisor): Argon2id check, then a 15-minute token."""
    user = db.scalar(select(Utilisateur).where(Utilisateur.username == body.username))
    # Same work whether the account exists or not (no username enumeration by timing).
    valid = verify_password(user.password_hash if user else DUMMY_HASH, body.password)
    if user is None or not valid or not user.active:
        log.warning("connexion refusée", extra={"action": "connexion_refusee"})
        raise HTTPException(
            status.HTTP_401_UNAUTHORIZED,
            "Identifiants invalides.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    if user.pending or user.role not in ROLES:
        raise HTTPException(
            status.HTTP_401_UNAUTHORIZED,
            "Identifiants invalides.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    ttl = timedelta(minutes=state.settings.jwt_ttl_minutes)
    token = create_token(state.jwt_key, subject=str(user.id), role=user.role, kind=STAFF, ttl=ttl)
    log.info("connexion", extra={"action": "connexion"})
    return TokenOut(access_token=token, expires_in=int(ttl.total_seconds()), role=user.role)


@router.get("/auth/me", response_model=UserOut, tags=["auth"])
def me(user: Utilisateur = Depends(STAFF_ANY)) -> UserOut:
    """The connected staff account."""
    return UserOut.model_validate(user)


# --- advisor requests ----------------------------------------------------------------


def escalation_out(e: Escalade) -> EscalationOut:
    last = e.exchanges[-1] if e.exchanges else None
    owner = e.conversation.client
    return EscalationOut(
        id=e.id,
        case_number=e.case_number,
        status=e.status,
        priority=round(e.priority, 2),
        priority_level=e.priority_level,
        reason=e.reason,
        summary=e.summary,
        created_at=e.created_at,
        taken_at=e.taken_at,
        closed_at=e.closed_at,
        advisor=e.advisor.username if e.advisor else None,
        intent=e.message.intent,
        script=e.message.script,
        corrected_intent=e.corrected_intent,
        client=owner.username if owner else None,
        exchanges=len(e.exchanges),
        last_exchange_at=last.created_at if last else None,
        last_exchange_author=last.author if last else None,
    )


@router.get("/escalades", response_model=list[EscalationOut], tags=["escalades"])
def escalation_queue(
    statuses: list[str] = Query(["nouveau", "en_cours"], alias="status"),
    limit: int = Query(50, ge=1, le=200),
    offset: int = Query(0, ge=0),
    _user: Utilisateur = Depends(STAFF_ANY),
    db: Session = Depends(get_db),
) -> list[EscalationOut]:
    """Requests sorted by priority (highest first), then by arrival time."""
    unknown = set(statuses) - set(ESCALATION_STATUSES)
    if unknown:
        raise HTTPException(
            status.HTTP_422_UNPROCESSABLE_CONTENT, f"Statut inconnu : {sorted(unknown)}"
        )
    rows = db.scalars(
        select(Escalade)
        .where(Escalade.status.in_(statuses))
        .order_by(Escalade.priority.desc(), Escalade.created_at.asc(), Escalade.case_number)
        .limit(limit)
        .offset(offset)
    )
    return [escalation_out(e) for e in rows]


def get_escalation(db: Session, escalation_id: uuid.UUID) -> Escalade:
    escalation = db.get(Escalade, escalation_id)
    if escalation is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Escalade introuvable.")
    return escalation


@router.get("/escalades/{escalation_id}", response_model=EscalationDetail, tags=["escalades"])
def escalation_detail(
    escalation_id: uuid.UUID,
    _user: Utilisateur = Depends(STAFF_ANY),
    db: Session = Depends(get_db),
    state: AppState = Depends(get_state),
) -> EscalationDetail:
    """Case file: message, NLU analysis, proposed fiche, history and advisor exchange."""
    e = get_escalation(db, escalation_id)
    message = e.message
    fiche = state.fiches.get(message.intent) if message.intent else None
    proposed = (
        {
            "id": fiche.id,
            "version": fiche.version,
            "title": fiche.titles["fr"],
            "etapes": list(fiche.sections["fr"]["etapes"]),
            "escalade": fiche.sections["fr"]["escalade"],
        }
        if fiche
        else None
    )
    history = db.scalars(
        select(Message).where(Message.conversation_id == e.conversation_id).order_by(Message.turn)
    )
    return EscalationDetail(
        **escalation_out(e).model_dump(),
        priority_contributions=e.priority_contributions,
        message=MessageOut.model_validate(message),
        analysis=message.analysis,
        proposed_fiche=proposed,
        history=[MessageOut.model_validate(m) for m in history],
        thread=[exchange_out(x) for x in e.exchanges],
    )


@router.patch("/escalades/{escalation_id}", response_model=EscalationOut, tags=["escalades"])
def update_escalation(
    escalation_id: uuid.UUID,
    body: EscalationUpdate,
    user: Utilisateur = Depends(ADVISOR),
    db: Session = Depends(get_db),
    state: AppState = Depends(get_state),
) -> EscalationOut:
    """``prendre`` (nouveau -> en_cours), then ``cloturer`` (en_cours -> cloture).

    Closing may correct the intent: the correction is stored on the escalation and as
    advisor feedback on the triggering message (exportable to enrich the gold set).
    """
    e = get_escalation(db, escalation_id)
    now = utcnow()
    if body.action == "prendre":
        # An "en_cours" case whose owner account was deleted (advisor_id null) is reclaimable.
        orphan = e.status == "en_cours" and e.advisor_id is None
        if e.status != "nouveau" and not orphan:
            raise HTTPException(status.HTTP_409_CONFLICT, "Escalade déjà prise ou clôturée.")
        e.status, e.advisor_id, e.taken_at = "en_cours", user.id, now
    else:
        if e.status != "en_cours":
            raise HTTPException(
                status.HTTP_409_CONFLICT, "Seule une escalade en cours peut être clôturée."
            )
        if e.advisor_id != user.id:
            raise HTTPException(
                status.HTTP_403_FORBIDDEN, "Escalade prise par un autre conseiller."
            )
        if body.corrected_intent is not None:
            if body.corrected_intent not in state.intents:
                raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Intention inconnue.")
            e.corrected_intent = body.corrected_intent
            message = e.message
            row = message.feedback or Feedback(message_id=message.id, author="conseiller")
            row.author = "conseiller"
            row.rating = "utile" if body.corrected_intent == message.intent else "a_corriger"
            row.corrected_intent = body.corrected_intent
            row.comment = None
            db.add(row)
        e.status, e.closed_at = "cloture", now
        if e.conversation.status == "escaladee":
            e.conversation.status = "ouverte"
    db.commit()
    log.info("escalade mise à jour", extra={"escalation": e.case_number, "action": body.action})
    return escalation_out(e)


@router.post(
    "/escalades/{escalation_id}/echanges",
    response_model=ExchangeOut,
    status_code=status.HTTP_201_CREATED,
    tags=["escalades"],
)
def write_to_customer(
    escalation_id: uuid.UUID,
    body: ExchangeIn,
    user: Utilisateur = Depends(ADVISOR),
    db: Session = Depends(get_db),
) -> ExchangeOut:
    """Advisor's answer to the customer, on a case the advisor has taken."""
    e = get_escalation(db, escalation_id)
    if e.status != "en_cours":
        raise HTTPException(
            status.HTTP_409_CONFLICT, "Prenez le dossier en charge avant de répondre au client."
        )
    if e.advisor_id != user.id:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Escalade prise par un autre conseiller.")
    text = body.text.strip()
    if not text:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Message vide.")
    row = EchangeConseiller(escalation_id=e.id, author="conseiller", advisor_id=user.id, text=text)
    db.add(row)
    db.commit()
    return exchange_out(row)


# --- analytics -----------------------------------------------------------------------


@router.get("/analytics/summary", tags=["analytique"])
def analytics_summary(
    days: int = Query(30, ge=1, le=365),
    _user: Utilisateur = Depends(ADMIN),
    db: Session = Depends(get_db),
    state: AppState = Depends(get_state),
) -> dict[str, Any]:
    """Volume, escalation rate, latency, split by script / decision / intent, feedback."""
    since = utcnow() - timedelta(days=days)
    recent = Message.created_at >= since

    def counts(column: Any) -> dict[str, int]:
        rows = db.execute(select(column, func.count()).where(recent).group_by(column)).all()
        return {str(k): int(n) for k, n in rows}

    total = int(db.scalar(select(func.count()).select_from(Message).where(recent)) or 0)
    escalations = int(
        db.scalar(select(func.count()).select_from(Escalade).where(Escalade.created_at >= since))
        or 0
    )
    top = db.execute(
        select(Message.intent, func.count())
        .where(recent, Message.intent.is_not(None))
        .group_by(Message.intent)
        .order_by(func.count().desc(), Message.intent)
        .limit(10)
    ).all()
    latencies = [
        float(lat["total"])
        for lat in db.scalars(
            select(Message.latency_ms).where(recent).order_by(Message.created_at.desc()).limit(5000)
        )
        if lat and "total" in lat
    ]
    ratings = db.execute(
        select(Feedback.rating, func.count())
        .where(Feedback.created_at >= since)
        .group_by(Feedback.rating)
    ).all()
    evaluation = None
    if state.model_version:
        ev = db.scalar(
            select(ExecutionEvaluation)
            .where(ExecutionEvaluation.model_version == state.model_version)
            .order_by(ExecutionEvaluation.evaluated_at.desc())
        )
        if ev is not None:
            evaluation = {"dataset": ev.dataset, "f1_macro": ev.f1_macro, "ece": ev.ece}
    return {
        "periode_jours": days,
        "messages": total,
        "escalades": escalations,
        "taux_escalade": round(escalations / total, 4) if total else 0.0,
        "latence_ms": {
            "p50": round(float(np.percentile(latencies, 50)), 1) if latencies else None,
            "p95": round(float(np.percentile(latencies, 95)), 1) if latencies else None,
        },
        "par_script": counts(Message.script),
        "par_decision": counts(Message.decision_action),
        "top_intentions": [{"intent": k, "messages": int(n)} for k, n in top],
        "feedback": {str(k): int(n) for k, n in ratings},
        "modele": {"version": state.model_version, "evaluation": evaluation},
    }


@router.get("/analytics/escalades", tags=["analytique"])
def analytics_escalations(
    _user: Utilisateur = Depends(ADMIN), db: Session = Depends(get_db)
) -> dict[str, Any]:
    """Queue counts by status and priority level (advisors' limited view of the dashboard)."""
    by_status = db.execute(select(Escalade.status, func.count()).group_by(Escalade.status)).all()
    by_level = db.execute(
        select(Escalade.priority_level, func.count())
        .where(Escalade.status != "cloture")
        .group_by(Escalade.priority_level)
    ).all()
    return {
        "par_statut": {str(k): int(n) for k, n in by_status},
        "ouvertes_par_niveau": {str(k): int(n) for k, n in by_level},
    }


# --- ML / data -----------------------------------------------------------------------


@router.get("/feedback/export", tags=["feedback"])
def export_corrections(
    _user: Utilisateur = Depends(ADMIN), db: Session = Depends(get_db)
) -> list[dict[str, Any]]:
    """Intent corrections (customers and advisors), to enrich the gold set."""
    rows = db.execute(
        select(Feedback, Message)
        .join(Message, Feedback.message_id == Message.id)
        .where(Feedback.corrected_intent.is_not(None))
        .order_by(Feedback.created_at)
    ).all()
    return [
        {
            "message_id": str(m.id),
            "text": m.text,
            "script": m.script,
            "predicted_intent": m.intent,
            "corrected_intent": f.corrected_intent,
            "author": f.author,
            "model_version": m.model_version,
            "created_at": f.created_at,
        }
        for f, m in rows
    ]


@router.get("/kb/fiches", tags=["base de connaissances"])
def kb_fiches(
    _user: Utilisateur = Depends(ADMIN), db: Session = Depends(get_db)
) -> list[dict[str, Any]]:
    """Fiches of the knowledge base (edited in ``kb/``, mirrored at start-up)."""
    rows = db.scalars(select(FicheKB).order_by(FicheKB.fiche_id, FicheKB.lang))
    out: dict[str, dict[str, Any]] = {}
    for r in rows:
        item = out.setdefault(
            r.fiche_id,
            {"id": r.fiche_id, "intent": r.intent, "version": r.version, "status": r.status},
        )
        item.setdefault("titles", {})[r.lang] = r.title
    return list(out.values())


@router.get("/models", tags=["modèles"])
def models(
    _user: Utilisateur = Depends(ADMIN), db: Session = Depends(get_db)
) -> list[dict[str, Any]]:
    """NLU model versions and their evaluations."""
    return [
        {
            "version": m.version,
            "encoder": m.encoder,
            "status": m.status,
            "mlflow_run": m.mlflow_run,
            "metrics": m.metrics,
            "evaluations": [
                {"dataset": e.dataset, "f1_macro": e.f1_macro, "ece": e.ece, "source": e.source}
                for e in m.evaluations
            ],
        }
        for m in db.scalars(select(ModeleNLU).order_by(ModeleNLU.registered_at))
    ]


@router.get("/config/decision", tags=["configuration"])
def decision_config(
    _user: Utilisateur = Depends(ADMIN), db: Session = Depends(get_db)
) -> dict[str, Any]:
    """Active decision configuration (read only: it lives in ``configs/decision.yaml``)."""
    row = db.scalar(select(ConfigDecision).where(ConfigDecision.active.is_(True)))
    if row is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Aucune configuration active.")
    return {"id": row.id, "content": row.content, "created_at": row.created_at}


# --- administration ------------------------------------------------------------------


@router.post(
    "/admin/users",
    response_model=UserOut,
    status_code=status.HTTP_201_CREATED,
    tags=["administration"],
)
def create_user(
    body: UserIn, _admin: Utilisateur = Depends(ADMIN), db: Session = Depends(get_db)
) -> UserOut:
    """Create an administrator or advisor account (password stored as an Argon2id hash)."""
    if db.scalar(select(Utilisateur).where(Utilisateur.username == body.username)):
        raise HTTPException(status.HTTP_409_CONFLICT, "Identifiant déjà utilisé.")
    user = Utilisateur(
        username=body.username, password_hash=hash_password(body.password), role=body.role
    )
    db.add(user)
    db.commit()
    log.info("compte créé", extra={"action": "creation_compte"})
    return UserOut.model_validate(user)


@router.get("/admin/users", response_model=list[UserOut], tags=["administration"])
def list_users(
    _admin: Utilisateur = Depends(ADMIN), db: Session = Depends(get_db)
) -> list[UserOut]:
    """Staff accounts (administrators and advisors)."""
    return [
        UserOut.model_validate(u)
        for u in db.scalars(select(Utilisateur).order_by(Utilisateur.username))
    ]


@router.get("/admin/clients", response_model=list[ClientAdminOut], tags=["administration"])
def list_clients(
    _admin: Utilisateur = Depends(ADMIN), db: Session = Depends(get_db)
) -> list[ClientAdminOut]:
    """Customer accounts with their number of conversations (never their messages)."""
    counts: dict[uuid.UUID, int] = {
        client_id: int(n)
        for client_id, n in db.execute(
            select(Conversation.client_id, func.count())
            .where(Conversation.client_id.is_not(None))
            .group_by(Conversation.client_id)
        ).tuples()
        if client_id is not None
    }
    return [
        ClientAdminOut(
            id=c.id,
            username=c.username,
            active=c.active,
            created_at=c.created_at,
            conversations=counts.get(c.id, 0),
        )
        for c in db.scalars(select(Client).order_by(Client.created_at.desc()))
    ]


@router.get(
    "/admin/conversations", response_model=list[ConversationSummary], tags=["administration"]
)
def all_conversations(
    scope: Literal["clients", "anonymes"] = "clients",
    limit: int = Query(100, ge=1, le=500),
    _admin: Utilisateur = Depends(ADMIN),
    db: Session = Depends(get_db),
) -> list[ConversationSummary]:
    """Conversations of the customers with an account, or of those without one."""
    where = (
        Conversation.client_id.is_not(None)
        if scope == "clients"
        else (Conversation.client_id.is_(None) & Conversation.staff_id.is_(None))
    )
    return summaries(db, where, limit=limit)


@router.get(
    "/admin/conversations/{session_id}",
    response_model=ConversationDetail,
    tags=["administration"],
)
def conversation_detail(
    session_id: str, _admin: Utilisateur = Depends(ADMIN), db: Session = Depends(get_db)
) -> ConversationDetail:
    """One conversation: assistant turns and exchange with the advisor (masked texts)."""
    c = db.scalar(select(Conversation).where(Conversation.session_id == session_id))
    if c is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Conversation introuvable.")
    last = max((m.created_at for m in c.messages), default=None)
    first = c.messages[0].text if c.messages else None
    return ConversationDetail(
        summary=summary(c, len(c.messages), last, first),
        messages=[MessageOut.model_validate(m) for m in c.messages],
        thread=advisor_thread(c.escalation),
    )


# --- staff's own assistant conversations -----------------------------------------------


@router.get("/staff/me/conversations", response_model=list[ConversationSummary], tags=["personnel"])
def staff_conversations(
    user: Utilisateur = Depends(STAFF_ANY), db: Session = Depends(get_db)
) -> list[ConversationSummary]:
    """The connected staff account's own assistant conversations."""
    return summaries(db, Conversation.staff_id == user.id)


@router.post(
    "/staff/me/sessions",
    response_model=SessionOut,
    status_code=status.HTTP_201_CREATED,
    tags=["personnel"],
)
def staff_new_conversation(
    user: Utilisateur = Depends(STAFF_ANY),
    db: Session = Depends(get_db),
    state: AppState = Depends(get_state),
) -> SessionOut:
    """Open a new assistant conversation kept with the staff account."""
    _, out = open_session(db, state, staff_id=user.id)
    db.commit()
    return out


@router.post(
    "/staff/me/conversations/{session_id}/session", response_model=SessionOut, tags=["personnel"]
)
def staff_resume(
    session_id: str,
    user: Utilisateur = Depends(STAFF_ANY),
    db: Session = Depends(get_db),
    state: AppState = Depends(get_state),
) -> SessionOut:
    """A session token for one of the staff account's own conversations."""
    conversation = db.scalar(
        select(Conversation).where(
            Conversation.session_id == session_id, Conversation.staff_id == user.id
        )
    )
    if conversation is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Conversation introuvable.")
    return session_token(state, conversation.session_id)
