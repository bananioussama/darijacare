// Chat multi-script (F-UI-01 à F-UI-04, maquette Figure 12). Le compte connecté (client,
// administrateur ou conseiller) garde ses conversations ; sans compte, la session de ce
// navigateur dure 24 h. Quand un dossier est ouvert avec un conseiller, la zone de saisie
// écrit au conseiller et l'échange s'affiche sous la conversation.
import { useCallback, useEffect, useRef, useState } from "react";

import { api, ApiError, streamChat } from "../api/client";
import type { AdvisorThread as Thread, MessagePage, Script, SessionOut } from "../api/types";
import AdvisorThread from "../components/AdvisorThread";
import Composer from "../components/Composer";
import { Icon } from "../components/Icons";
import {
  AssistantBubble,
  ClientBubble,
  type AssistantTurn,
  type Turn,
} from "../components/MessageView";
import { ADVISOR_REQUEST, EXAMPLES, SCRIPT_LABELS } from "../lib/labels";
import {
  currentConversation,
  openOwnedSession,
  todaysConversation,
  setCurrentConversation,
  useOwner,
} from "../lib/owner";
import { currentSession, saveSession, touchSession, updateSession } from "../lib/sessions";
import { useTitle } from "../lib/useTitle";

let sequence = 0;
const nextKey = (): string => `tour-${++sequence}`;

export function historyTurns(page: MessagePage): Turn[] {
  return page.items.flatMap((m): Turn[] => [
    { kind: "client", key: `c-${m.id}`, text: m.text },
    {
      kind: "assistant",
      key: `a-${m.id}`,
      status: "done",
      text: m.reply,
      script: m.script,
      messageId: m.id,
      action: m.decision_action,
      confidence: m.confidence,
      sources: m.sources,
    },
  ]);
}

const POLL_MS = 5000;

const SESSION_LOST =
  "Votre session a expiré ou a été fermée. Renvoyez votre message : une nouvelle session sera ouverte.";

/** Conversation en cours : jeton de session et identifiant. */
interface Active {
  session_id: string;
  token: string;
}

export default function ChatPage() {
  useTitle("Assistant");
  const owner = useOwner();
  const staff = owner?.kind === "staff";
  const [session, setSession] = useState<Active | null>(() => (owner ? null : currentSession()));
  const [turns, setTurns] = useState<Turn[]>([]);
  const [thread, setThread] = useState<Thread | null>(null);
  const [busy, setBusy] = useState(false);
  const [lastScript, setLastScript] = useState<Script>("mixed");
  const [notice, setNotice] = useState<string | null>(null);
  const initialSession = useRef(session);
  // Vrai dès que l'utilisateur agit : la reprise automatique ne doit plus rien remplacer.
  const startedRef = useRef(false);
  const abortRef = useRef<AbortController | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  // Reprendre la conversation à l'ouverture (F-UI-05), seulement si elle date du jour même :
  // celle du compte connecté, sinon la session anonyme de ce navigateur.
  useEffect(() => {
    const controller = new AbortController();
    async function resume(): Promise<void> {
      let active = initialSession.current;
      if (owner) {
        // Conversation choisie aujourd'hui, sinon la dernière du compte si elle date
        // d'aujourd'hui (reconnexion le même jour) ; un autre jour : nouvelle page.
        const sessionId =
          currentConversation(owner.key) ?? (await todaysConversation(owner).catch(() => null));
        if (!sessionId || controller.signal.aborted || startedRef.current) return;
        setCurrentConversation(owner.key, sessionId);
        try {
          const out = await openOwnedSession(owner, sessionId);
          if (startedRef.current) return;
          active = { session_id: out.session_id, token: out.session_token };
          setSession(active);
        } catch {
          setCurrentConversation(owner.key, null);
          return;
        }
      }
      if (!active) return;
      try {
        const page = await api<MessagePage>(
          `/sessions/${encodeURIComponent(active.session_id)}/messages?limit=100`,
          { token: active.token, signal: controller.signal },
        );
        setTurns(historyTurns(page));
        const last = page.items.at(-1);
        if (last) setLastScript(last.script);
      } catch (error) {
        if (error instanceof ApiError && [401, 403, 404].includes(error.status)) {
          if (owner) setCurrentConversation(owner.key, null);
          else updateSession(active.session_id, { closed: true });
          setSession(null);
        }
      }
    }
    void resume();
    return () => controller.abort();
    // Une seule reprise au montage (la page est remontée quand le compte change).
  }, []);

  useEffect(() => () => abortRef.current?.abort(), []);

  // Dossier ouvert avec un conseiller et messages échangés (pas pour le personnel).
  const loadThread = useCallback(
    async (active: Active): Promise<void> => {
      if (staff) return;
      try {
        setThread(
          await api<Thread>(`/sessions/${encodeURIComponent(active.session_id)}/conseiller`, {
            token: active.token,
          }),
        );
      } catch {
        // l'échange reste affiché tel quel ; la prochaine lecture réessaie
      }
    },
    [staff],
  );

  useEffect(() => {
    setThread(null);
    if (session) void loadThread(session);
  }, [session, loadThread]);

  const caseOpen = !!thread?.case && thread.case.status !== "cloture";
  useEffect(() => {
    if (!session || !caseOpen) return undefined;
    const timer = window.setInterval(() => void loadThread(session), POLL_MS);
    return () => window.clearInterval(timer);
  }, [session, caseOpen, loadThread]);

  useEffect(() => {
    // Without messages, keep the page at the top (title and examples in view).
    if (turns.length > 0) endRef.current?.scrollIntoView({ block: "end" });
  }, [turns]);

  // Un nouveau message de l'échange avec le conseiller (ou l'ouverture du dossier) reste
  // visible au-dessus de la zone de saisie.
  const exchangeCount = thread?.case ? thread.messages.length : -1;
  useEffect(() => {
    if (exchangeCount >= 0) endRef.current?.scrollIntoView({ block: "end" });
  }, [exchangeCount]);

  const patch = useCallback(
    (
      key: string,
      change: Partial<AssistantTurn> | ((t: AssistantTurn) => Partial<AssistantTurn>),
    ) => {
      setTurns((all) =>
        all.map((t) =>
          t.kind === "assistant" && t.key === key
            ? { ...t, ...(typeof change === "function" ? change(t) : change) }
            : t,
        ),
      );
    },
    [],
  );

  function forget(active: Active): void {
    if (owner) setCurrentConversation(owner.key, null);
    else updateSession(active.session_id, { closed: true });
    setSession(null);
  }

  async function send(text: string, requestHuman = false): Promise<void> {
    if (busy) return;
    startedRef.current = true;
    setBusy(true);
    setNotice(null);
    const key = nextKey();
    setTurns((all) => [
      ...all,
      { kind: "client", key: nextKey(), text },
      { kind: "assistant", key, status: "streaming", text: "", sources: [] },
    ]);
    const controller = new AbortController();
    abortRef.current = controller;
    let active = session;
    try {
      if (owner && !active) {
        // Conversation gardée avec le compte : ouverte avant le premier message.
        const out = await openOwnedSession(owner, null);
        active = { session_id: out.session_id, token: out.session_token };
        setCurrentConversation(owner.key, active.session_id);
        setSession(active);
      }
      await streamChat({
        text,
        requestHuman,
        token: active?.token ?? null,
        signal: controller.signal,
        onEvent: (event) => {
          switch (event.type) {
            case "session":
              if (event.data.session_token && !owner) {
                active = saveSession(
                  event.data.session_id,
                  event.data.session_token,
                  event.data.expires_in ?? 24 * 3600,
                  text.slice(0, 80),
                );
                setSession(active);
              }
              break;
            case "analysis":
              setLastScript(event.data.script);
              patch(key, {
                messageId: event.data.message_id,
                script: event.data.script,
                nlu: event.data.nlu,
                decision: event.data.decision,
              });
              break;
            case "token":
              patch(key, (t) => ({ text: t.text + event.data.text }));
              break;
            case "sources":
              patch(key, { sources: event.data });
              break;
            case "done":
              patch(key, { status: "done", escalation: event.data.escalation });
              if (event.data.escalation && active) void loadThread(active);
              break;
          }
        },
      });
      patch(key, (t) =>
        t.status === "streaming" ? { status: "error", error: "Réponse interrompue." } : {},
      );
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      let message = error instanceof ApiError ? error.message : "Erreur inattendue.";
      if (error instanceof ApiError && [401, 404, 409].includes(error.status) && active) {
        forget(active);
        message = SESSION_LOST;
      }
      patch(key, { status: "error", error: message });
    } finally {
      if (!owner && active) touchSession(active.session_id);
      setBusy(false);
    }
  }

  async function writeToAdvisor(text: string): Promise<void> {
    if (!session || busy) return;
    setBusy(true);
    setNotice(null);
    try {
      await api(`/sessions/${encodeURIComponent(session.session_id)}/conseiller`, {
        method: "POST",
        body: { text },
        token: session.token,
      });
      if (!owner) touchSession(session.session_id);
      await loadThread(session);
    } catch (error) {
      setNotice(error instanceof ApiError ? error.message : "Message non envoyé.");
      await loadThread(session);
    } finally {
      setBusy(false);
    }
  }

  async function newSession(): Promise<void> {
    startedRef.current = true;
    abortRef.current?.abort();
    if (session) {
      try {
        const out = await api<SessionOut>(
          `/sessions/${encodeURIComponent(session.session_id)}/reset`,
          { method: "POST", token: session.token },
        );
        if (owner) {
          setCurrentConversation(owner.key, out.session_id);
          setSession({ session_id: out.session_id, token: out.session_token });
        } else {
          updateSession(session.session_id, { closed: true });
          setSession(saveSession(out.session_id, out.session_token, out.expires_in));
        }
      } catch {
        forget(session);
      }
    }
    setTurns([]);
    setThread(null);
    setBusy(false);
    setNotice("Nouvelle session ouverte.");
  }

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col">
      <section className="flex min-w-0 flex-1 flex-col" aria-labelledby="titre-chat">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="surtitre">
              {staff ? "Mon assistant (compte du personnel)" : "Espace client"}
            </p>
            <h1 id="titre-chat" className="titre-page mt-1">
              Assistant clientèle
            </h1>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="bouton-secondaire" onClick={() => void newSession()}>
              <Icon name="refresh" className="size-4" />
              Nouvelle session
            </button>
          </div>
        </header>
        {notice && (
          <p
            role="status"
            className="mt-4 self-start rounded-full bg-[#ECFDF3] px-3 py-1 text-sm font-medium text-[#14532D] ring-1 ring-[#14532D]/15"
          >
            {notice}
          </p>
        )}

        <div className="mt-6 min-h-64 flex-1 space-y-5" aria-live="polite">
          {turns.length === 0 && (
            <div className="carte apparition overflow-hidden">
              <div className="bg-linear-to-br from-lavande via-white to-white px-6 pt-7 pb-5 sm:px-8">
                <span className="grid size-12 place-items-center rounded-2xl bg-white text-vif shadow-sm ring-1 ring-bord">
                  <Icon name="sparkle" className="size-6" />
                </span>
                <h2 className="mt-4 text-xl font-bold tracking-tight text-texte">
                  Comment pouvons-nous vous aider ?
                </h2>
                <p className="mt-1 text-sm text-texte-2">
                  Recharge, facture, connexion, carte SIM… Décrivez votre demande dans l'écriture de
                  votre choix.
                </p>
              </div>
              <div className="px-6 pb-6 sm:px-8">
                <h3 className="text-xs font-semibold tracking-[0.14em] text-texte-2 uppercase">
                  Essayez un exemple
                </h3>
                <ul className="mt-3 grid gap-3 sm:grid-cols-2">
                  {EXAMPLES.map((example) => (
                    <li key={example.text}>
                      <button
                        type="button"
                        className="carte-interactive flex h-full w-full flex-col items-start gap-2 p-4 text-start shadow-none disabled:cursor-not-allowed disabled:opacity-55"
                        disabled={busy}
                        onClick={() => void send(example.text)}
                      >
                        <span className="rounded-full bg-lavande px-2.5 py-0.5 text-xs font-semibold text-profond">
                          {SCRIPT_LABELS[example.script]}
                        </span>
                        <span dir="auto" className="w-full text-sm leading-relaxed text-texte">
                          {example.text}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}
          {turns.map((turn) =>
            turn.kind === "client" ? (
              <ClientBubble key={turn.key} turn={turn} />
            ) : (
              <AssistantBubble key={turn.key} turn={turn} sessionToken={session?.token ?? null} />
            ),
          )}
          {thread?.case && (
            <AdvisorThread advisorCase={thread.case} messages={thread.messages} right="client" />
          )}
          {/* Marge de défilement : la zone de saisie collée en bas ne masque pas la fin. */}
          <div ref={endRef} className="scroll-mb-60" />
        </div>

        <div className="sticky bottom-0 mt-6 bg-linear-to-t from-gris from-70% to-transparent pt-6 pb-3">
          <div className={`carte p-3 sm:p-4 ${caseOpen ? "ring-2 ring-vif/30" : ""}`}>
            {caseOpen ? (
              <Composer
                key="conseiller"
                disabled={busy}
                minChars={1}
                label="Message au conseiller"
                placeholder="Écrivez à votre conseiller…"
                onSend={(text) => void writeToAdvisor(text)}
              />
            ) : (
              <Composer key="assistant" disabled={busy} onSend={(text) => void send(text)} />
            )}
            <div className="mt-1 flex flex-wrap items-center justify-between gap-2 border-t border-bord pt-3">
              {caseOpen ? (
                <p className="text-xs text-texte-2">
                  Vos messages vont au conseiller du dossier {thread?.case?.case_number}.
                  {!owner && " Sans compte, cet échange reste lisible 24 heures."}
                </p>
              ) : staff ? (
                <p className="text-xs text-texte-2">
                  Compte du personnel : vos conversations sont gardées, sans demande de conseiller.
                </p>
              ) : (
                <>
                  <p className="hidden text-xs text-texte-2 sm:block">
                    Besoin d'une personne ? Un conseiller reprend votre demande.
                  </p>
                  <button
                    type="button"
                    className="bouton-secondaire"
                    disabled={busy}
                    onClick={() => void send(ADVISOR_REQUEST[lastScript], true)}
                  >
                    <Icon name="headset" className="size-4" />
                    Parler à un conseiller
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
