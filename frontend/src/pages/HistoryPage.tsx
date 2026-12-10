// Mes conversations (F-UI-05).
// * Compte client ou membre du personnel : les conversations du compte, lues sur le serveur.
// * Administrateur : ses propres conversations, puis celles des clients enregistrés, puis
//   celles des clients sans compte (lecture seule).
// * Sans compte : les sessions de ce navigateur (24 h).
// Une session ne voit que ses propres messages : chaque lecture utilise son propre jeton.
import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router";

import { api, ApiError } from "../api/client";
import type {
  AdvisorThread as Thread,
  ConversationDetail,
  ConversationSummary,
  MessageOut,
  MessagePage,
} from "../api/types";
import AdvisorThread from "../components/AdvisorThread";
import { StatusPill } from "../components/Badges";
import { AssistantBubble, ClientBubble } from "../components/MessageView";
import { useAuth } from "../lib/auth";
import { formatDate } from "../lib/labels";
import {
  currentConversation,
  openOwnedSession,
  setCurrentConversation,
  useOwner,
  type Owner,
} from "../lib/owner";
import { currentSession, isExpired, listSessions, type StoredSession } from "../lib/sessions";
import { useTitle } from "../lib/useTitle";
import { historyTurns } from "./ChatPage";

const CONVERSATION_STATUS: Record<string, string> = {
  ouverte: "Ouverte",
  escaladee: "Transmise à un conseiller",
  close: "Fermée",
};

function errorText(e: unknown): string {
  return e instanceof ApiError ? e.message : "Erreur inattendue.";
}

/** Fil d'une conversation : tours de l'assistant puis échange avec le conseiller. */
function Reading({
  messages,
  token,
  thread,
}: {
  messages: MessageOut[];
  token: string | null;
  thread: Thread | null;
}) {
  const page: MessagePage = { items: messages, total: messages.length, limit: 100, offset: 0 };
  return (
    <div className="space-y-5">
      {messages.length === 0 ? (
        <p className="carte p-4 text-texte-2">Aucun message.</p>
      ) : (
        historyTurns(page).map((turn) =>
          turn.kind === "client" ? (
            <ClientBubble key={turn.key} turn={turn} />
          ) : (
            <AssistantBubble key={turn.key} turn={turn} sessionToken={token} />
          ),
        )
      )}
      {thread?.case && (
        <AdvisorThread advisorCase={thread.case} messages={thread.messages} right="client" />
      )}
    </div>
  );
}

interface Loaded {
  messages: MessageOut[];
  token: string | null;
  thread: Thread | null;
}

/** Conversation du compte connecté : jeton de session, messages et échange. */
async function loadOwn(owner: Owner, sessionId: string, signal: AbortSignal): Promise<Loaded> {
  const out = await openOwnedSession(owner, sessionId);
  const path = `/sessions/${encodeURIComponent(sessionId)}`;
  const page = await api<MessagePage>(`${path}/messages?limit=100`, {
    token: out.session_token,
    signal,
  });
  const thread =
    owner.kind === "client"
      ? await api<Thread>(`${path}/conseiller`, { token: out.session_token, signal })
      : null;
  return { messages: page.items, token: out.session_token, thread };
}

function ConversationItem({
  c,
  selected,
  current,
  showOwner,
  onSelect,
}: {
  c: ConversationSummary;
  selected: boolean;
  current: boolean;
  showOwner: boolean;
  onSelect: () => void;
}) {
  return (
    <li>
      <button
        type="button"
        aria-current={selected ? "true" : undefined}
        className={`w-full rounded-carte p-3 text-start ring-1 transition ${
          selected ? "bg-lavande ring-vif" : "bg-white ring-bord hover:bg-gris"
        }`}
        onClick={onSelect}
      >
        <span className="flex items-center justify-between gap-2">
          <span className="text-sm font-semibold">{formatDate(c.last_at ?? c.created_at)}</span>
          {c.escalation_status && <StatusPill status={c.escalation_status} />}
        </span>
        {showOwner && (
          <span className="mt-0.5 block text-xs font-semibold text-vif" dir="ltr">
            {c.owner ?? "Client sans compte"}
          </span>
        )}
        <span className="mt-0.5 block truncate text-sm" dir="auto">
          {c.preview || "Nouvelle conversation"}
        </span>
        <span className="text-xs text-texte-2">
          {current ? "En cours" : (CONVERSATION_STATUS[c.status] ?? c.status)} · {c.messages}{" "}
          message{c.messages > 1 ? "s" : ""}
          {c.case_number && (
            <>
              {" "}
              · <span dir="ltr">{c.case_number}</span>
            </>
          )}
        </span>
      </button>
    </li>
  );
}

function Group({
  title,
  hint,
  items,
  empty,
  selected,
  current,
  showOwner,
  onSelect,
}: {
  title: string;
  hint?: string;
  items: ConversationSummary[] | null;
  empty: string;
  selected: string | null;
  current: string | null;
  showOwner: boolean;
  onSelect: (sessionId: string) => void;
}) {
  return (
    <section aria-label={title} className="space-y-2">
      <h2 className="flex items-baseline justify-between gap-2 text-sm font-bold tracking-wide text-profond uppercase">
        {title}
        <span className="text-xs font-semibold text-texte-2">{items?.length ?? "…"}</span>
      </h2>
      {hint && <p className="text-xs text-texte-2">{hint}</p>}
      {items === null ? (
        <p className="text-sm text-texte-2">Chargement…</p>
      ) : items.length === 0 ? (
        <p className="rounded-carte bg-white p-3 text-sm text-texte-2 ring-1 ring-bord">{empty}</p>
      ) : (
        <ul className="max-h-96 space-y-2 overflow-y-auto pe-1">
          {items.map((c) => (
            <ConversationItem
              key={c.session_id}
              c={c}
              selected={selected === c.session_id}
              current={current === c.session_id}
              showOwner={showOwner}
              onSelect={() => onSelect(c.session_id)}
            />
          ))}
        </ul>
      )}
    </section>
  );
}

/** Conversations du compte connecté (client ou personnel) et, pour l'administrateur, celles
 * des clients. */
function AccountHistory({ owner, admin }: { owner: Owner; admin: boolean }) {
  const navigate = useNavigate();
  const [mine, setMine] = useState<ConversationSummary[] | null>(null);
  const [registered, setRegistered] = useState<ConversationSummary[] | null>(null);
  const [anonymous, setAnonymous] = useState<ConversationSummary[] | null>(null);
  const [selected, setSelected] = useState<{ id: string; own: boolean } | null>(null);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [error, setError] = useState<string | null>(null);
  const current = currentConversation(owner.key);

  useEffect(() => {
    owner
      .call<ConversationSummary[]>(`${owner.prefix}/conversations`)
      .then((list) => {
        setMine(list);
        setSelected((s) => s ?? (list[0] ? { id: list[0].session_id, own: true } : null));
      })
      .catch((e: unknown) => {
        setMine([]);
        setError(errorText(e));
      });
    if (!admin) return;
    owner
      .call<ConversationSummary[]>("/admin/conversations?scope=clients")
      .then(setRegistered)
      .catch(() => setRegistered([]));
    owner
      .call<ConversationSummary[]>("/admin/conversations?scope=anonymes")
      .then(setAnonymous)
      .catch(() => setAnonymous([]));
  }, [owner, admin]);

  useEffect(() => {
    setLoaded(null);
    setError(null);
    if (!selected) return undefined;
    const controller = new AbortController();
    const load = selected.own
      ? loadOwn(owner, selected.id, controller.signal)
      : owner
          .call<ConversationDetail>(`/admin/conversations/${encodeURIComponent(selected.id)}`, {
            signal: controller.signal,
          })
          .then((d): Loaded => ({ messages: d.messages, token: null, thread: d.thread }));
    load.then(setLoaded).catch((e: unknown) => {
      if (!(e instanceof DOMException && e.name === "AbortError")) setError(errorText(e));
    });
    return () => controller.abort();
  }, [owner, selected]);

  function resume(sessionId: string): void {
    setCurrentConversation(owner.key, sessionId);
    navigate("/");
  }

  const all = [...(mine ?? []), ...(registered ?? []), ...(anonymous ?? [])];
  const chosen = selected ? all.find((c) => c.session_id === selected.id) : undefined;
  const pick = (own: boolean) => (id: string) => setSelected({ id, own });

  return (
    <div className="flex flex-col gap-6 lg:flex-row">
      <div className="space-y-6 lg:w-80 lg:shrink-0">
        <Group
          title={admin ? "Mes conversations" : "Conversations"}
          items={mine}
          empty="Aucune conversation pour l'instant : commencez-en une dans l'assistant."
          selected={selected?.own ? selected.id : null}
          current={current}
          showOwner={false}
          onSelect={pick(true)}
        />
        {admin && (
          <>
            <hr className="border-t-2 border-bord" />
            <Group
              title="Clients enregistrés"
              hint="Conversations des clients qui ont un compte."
              items={registered}
              empty="Aucune conversation de client enregistré."
              selected={selected && !selected.own ? selected.id : null}
              current={null}
              showOwner
              onSelect={pick(false)}
            />
            <div className="h-2" aria-hidden="true" />
            <Group
              title="Clients sans compte"
              hint="Conversations non enregistrées : lisibles par le client pendant 24 heures."
              items={anonymous}
              empty="Aucune conversation sans compte."
              selected={selected && !selected.own ? selected.id : null}
              current={null}
              showOwner
              onSelect={pick(false)}
            />
          </>
        )}
      </div>
      <section className="min-w-0 flex-1 space-y-4" aria-label="Fil de la conversation">
        {chosen && (
          <div className="carte flex flex-wrap items-center justify-between gap-3 px-4 py-3">
            <p className="text-sm text-texte-2">
              {selected?.own ? (
                "Votre conversation"
              ) : (
                <>
                  Conversation de{" "}
                  <strong className="text-texte" dir="ltr">
                    {chosen.owner ?? "client sans compte"}
                  </strong>{" "}
                  · lecture seule
                </>
              )}{" "}
              · commencée le {formatDate(chosen.created_at)}
            </p>
            {selected?.own && chosen.status !== "close" && (
              <button
                type="button"
                className="bouton-principal"
                onClick={() => resume(chosen.session_id)}
              >
                Reprendre dans l'assistant
              </button>
            )}
          </div>
        )}
        {error && (
          <p className="carte p-4 text-[#9B1C1C]" role="alert">
            {error}
          </p>
        )}
        {!chosen && !error && (
          <p className="carte p-5 text-texte-2">Choisissez une conversation dans la liste.</p>
        )}
        {loaded && <Reading {...loaded} />}
      </section>
    </div>
  );
}

export default function HistoryPage() {
  useTitle("Mes conversations");
  const owner = useOwner();
  const { user } = useAuth();
  if (owner) {
    const admin = owner.kind === "staff" && user?.role === "admin";
    return (
      <div className="space-y-4">
        <h1 className="titre-page">Mes conversations</h1>
        <p className="text-sm text-texte-2">
          {owner.kind === "client" ? (
            <>
              Toutes les conversations de votre compte <strong>{owner.username}</strong>. Les autres
              clients ne peuvent pas les lire.
            </>
          ) : admin ? (
            "Vos propres conversations avec l'assistant, puis celles des clients (lecture seule)."
          ) : (
            "Vos propres conversations avec l'assistant."
          )}
        </p>
        <AccountHistory owner={owner} admin={admin} />
      </div>
    );
  }
  return <BrowserHistory />;
}

function statusOf(session: StoredSession, current: StoredSession | null): string {
  if (isExpired(session)) return "Expirée";
  if (session.closed) return "Fermée";
  return current?.session_id === session.session_id ? "En cours" : "Ouverte";
}

function BrowserHistory() {
  const navigate = useNavigate();
  const [sessions] = useState<StoredSession[]>(listSessions);
  const [selected, setSelected] = useState<StoredSession | null>(() => listSessions()[0] ?? null);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [error, setError] = useState<string | null>(null);
  const current = currentSession();

  useEffect(() => {
    setLoaded(null);
    setError(null);
    if (!selected) return undefined;
    if (isExpired(selected)) {
      setError("Session expirée : son historique n'est plus accessible (jeton valable 24 h).");
      return undefined;
    }
    const controller = new AbortController();
    const path = `/sessions/${encodeURIComponent(selected.session_id)}`;
    const options = { token: selected.token, signal: controller.signal };
    Promise.all([
      api<MessagePage>(`${path}/messages?limit=100`, options),
      api<Thread>(`${path}/conseiller`, options),
    ])
      .then(([page, thread]) => setLoaded({ messages: page.items, token: selected.token, thread }))
      .catch((e: unknown) => {
        if (e instanceof ApiError) setError(e.message);
      });
    return () => controller.abort();
  }, [selected]);

  return (
    <div className="space-y-4">
      <h1 className="titre-page">Mes conversations</h1>
      <p className="text-sm text-texte-2">
        Sans compte, les conversations de ce navigateur restent lisibles 24 heures.{" "}
        <Link to="/inscription" className="font-semibold text-vif underline">
          Créez un compte
        </Link>{" "}
        pour les garder.
      </p>
      {sessions.length === 0 ? (
        <p className="carte p-5">
          Aucune session pour l'instant : commencez une conversation dans l'assistant.
        </p>
      ) : (
        <div className="flex flex-col gap-4 lg:flex-row">
          <ul className="space-y-2 lg:w-72" aria-label="Sessions">
            {sessions.map((s) => (
              <li key={s.session_id}>
                <button
                  type="button"
                  aria-current={selected?.session_id === s.session_id ? "true" : undefined}
                  className={`w-full rounded-carte p-3 text-start ring-1 ${
                    selected?.session_id === s.session_id
                      ? "bg-lavande ring-vif"
                      : "bg-white ring-lavande hover:bg-gris"
                  }`}
                  onClick={() => setSelected(s)}
                >
                  <span className="block text-sm font-semibold">{formatDate(s.created_at)}</span>
                  <span className="block truncate text-sm" dir="auto">
                    {s.preview || "Nouvelle conversation"}
                  </span>
                  <span className="text-xs text-texte-2">{statusOf(s, current)}</span>
                </button>
              </li>
            ))}
          </ul>
          <section className="min-w-0 flex-1 space-y-4" aria-label="Fil de la session">
            {selected && current?.session_id === selected.session_id && (
              <button type="button" className="bouton-principal" onClick={() => navigate("/")}>
                Reprendre dans l'assistant
              </button>
            )}
            {error && (
              <p className="carte p-4 text-[#9B1C1C]" role="alert">
                {error}
              </p>
            )}
            {loaded && <Reading {...loaded} />}
          </section>
        </div>
      )}
    </div>
  );
}
