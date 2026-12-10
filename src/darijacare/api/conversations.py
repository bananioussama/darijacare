"""Conversation listings shared by the customer, staff and administrator routes.

A summary gives the start of the first message (masked), the number of messages, the
owner (customer account, staff account or none) and the case opened with an advisor.
"""

from __future__ import annotations

from typing import Any, Literal

from sqlalchemy import ColumnElement, func, select
from sqlalchemy.orm import Session

from darijacare.api.models import Conversation, EchangeConseiller, Escalade, Message
from darijacare.api.schemas import AdvisorCase, AdvisorThread, ConversationSummary, ExchangeOut

PREVIEW_CHARS = 80


def summaries(
    db: Session, where: ColumnElement[bool], limit: int | None = None
) -> list[ConversationSummary]:
    """Summaries of the conversations matching ``where``, most recent first."""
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
    query = (
        select(Conversation, stats.c.n, stats.c.last_at, first.c.text)
        .outerjoin(stats, stats.c.conversation_id == Conversation.id)
        .outerjoin(first, first.c.conversation_id == Conversation.id)
        .where(where)
        .order_by(func.coalesce(stats.c.last_at, Conversation.created_at).desc())
    )
    if limit is not None:
        query = query.limit(limit)
    return [summary(c, int(n or 0), last_at, text) for c, n, last_at, text in db.execute(query)]


def summary(c: Conversation, n: int, last_at: Any, text: str | None) -> ConversationSummary:
    kind: Literal["client", "personnel", "anonyme"]
    if c.client_id is not None:
        kind, owner = "client", c.client.username if c.client else None
    elif c.staff_id is not None:
        kind, owner = "personnel", c.staff.username if c.staff else None
    else:
        kind, owner = "anonyme", None
    e = c.escalation
    return ConversationSummary(
        session_id=c.session_id,
        created_at=c.created_at,
        status=c.status,
        messages=n,
        preview=(text or "")[:PREVIEW_CHARS],
        last_at=last_at,
        owner=owner,
        owner_kind=kind,
        case_number=e.case_number if e else None,
        escalation_status=e.status if e else None,
    )


def exchange_out(x: EchangeConseiller) -> ExchangeOut:
    return ExchangeOut(
        id=x.id,
        author=x.author,  # type: ignore[arg-type]
        text=x.text,
        created_at=x.created_at,
        advisor=x.advisor.username if x.advisor else None,
    )


def advisor_thread(e: Escalade | None) -> AdvisorThread:
    """The case of a conversation and its exchange with the advisor (customer view)."""
    if e is None:
        return AdvisorThread(case=None, messages=[])
    return AdvisorThread(
        case=AdvisorCase(
            case_number=e.case_number,
            status=e.status,
            advisor=e.advisor.username if e.advisor else None,
            created_at=e.created_at,
            taken_at=e.taken_at,
            closed_at=e.closed_at,
        ),
        messages=[exchange_out(x) for x in e.exchanges],
    )


__all__ = ["advisor_thread", "exchange_out", "summaries", "summary"]
