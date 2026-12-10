// Sessions client anonymes connues de ce navigateur (F-UI-05 « reprendre l'échange »).
// Le jeton de session (24 h) ne donne accès qu'à sa propre conversation.
import { readJson, writeJson } from "./storage";

export interface StoredSession {
  session_id: string;
  token: string;
  created_at: string;
  expires_at: string;
  preview: string;
  closed: boolean;
  /** Dernier échange (message à l'assistant ou au conseiller), à défaut ``created_at``. */
  last_at?: string;
}

const KEY = "darijacare.sessions";
const MAX_SESSIONS = 10;

export function listSessions(): StoredSession[] {
  return readJson<StoredSession[]>("local", KEY, []);
}

export function isExpired(session: StoredSession, now = Date.now()): boolean {
  return Date.parse(session.expires_at) <= now;
}

/** Même jour du calendrier local (« aujourd'hui » si ``now`` est omis). */
export function sameDay(iso: string | null | undefined, now = new Date()): boolean {
  if (!iso) return false;
  const d = new Date(iso);
  return (
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate()
  );
}

/** Session à poursuivre dans le chat : la plus récente, ouverte, non expirée et utilisée
 * aujourd'hui. Une conversation d'un autre jour laisse place à une nouvelle page. */
export function currentSession(now = new Date()): StoredSession | null {
  return (
    listSessions().find(
      (s) => !s.closed && !isExpired(s, now.getTime()) && sameDay(s.last_at ?? s.created_at, now),
    ) ?? null
  );
}

/** Note l'activité d'une session (pour la règle « même jour »). */
export function touchSession(session_id: string): void {
  updateSession(session_id, { last_at: new Date().toISOString() });
}

export function saveSession(
  session_id: string,
  token: string,
  expiresInSeconds: number,
  preview = "",
): StoredSession {
  const now = new Date();
  const entry: StoredSession = {
    session_id,
    token,
    created_at: now.toISOString(),
    expires_at: new Date(now.getTime() + expiresInSeconds * 1000).toISOString(),
    preview,
    closed: false,
  };
  const others = listSessions().filter((s) => s.session_id !== session_id);
  writeJson("local", KEY, [entry, ...others].slice(0, MAX_SESSIONS));
  return entry;
}

export function updateSession(session_id: string, patch: Partial<StoredSession>): void {
  writeJson(
    "local",
    KEY,
    listSessions().map((s) => (s.session_id === session_id ? { ...s, ...patch } : s)),
  );
}
