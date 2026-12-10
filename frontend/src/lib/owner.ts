// Compte propriétaire des conversations de l'assistant : membre du personnel connecté
// (administrateur ou conseiller : « mode personnel ») sinon compte client. Sans compte,
// les conversations restent celles du navigateur (24 h).
import { useMemo } from "react";

import type { RequestOptions } from "../api/client";
import type { ConversationSummary, SessionOut } from "../api/types";
import { useAuth, useStaffApi } from "./auth";
import { CURRENT_KEY, useClient, useClientApi } from "./clientAuth";
import { sameDay } from "./sessions";
import { readJson, removeKey, writeJson } from "./storage";

export type Call = <T>(path: string, options?: RequestOptions) => Promise<T>;

export interface Owner {
  kind: "client" | "staff";
  /** Clé de stockage propre au compte (``staff:admin``, ``client:oussama``). */
  key: string;
  username: string;
  /** Préfixe des routes du compte : ``/staff/me`` ou ``/clients/me``. */
  prefix: string;
  call: Call;
}

export function useOwner(): Owner | null {
  const { user } = useAuth();
  const { client } = useClient();
  const staffCall = useStaffApi();
  const clientCall = useClientApi();
  return useMemo(() => {
    if (user) {
      return {
        kind: "staff",
        key: `staff:${user.username}`,
        username: user.username,
        prefix: "/staff/me",
        call: staffCall,
      };
    }
    if (client) {
      return {
        kind: "client",
        key: `client:${client.username}`,
        username: client.username,
        prefix: "/clients/me",
        call: clientCall,
      };
    }
    return null;
  }, [user, client, staffCall, clientCall]);
}

interface StoredCurrent {
  key: string;
  session_id: string;
  /** Jour où cette conversation a été choisie : elle ne vaut que pour ce jour-là. */
  at?: string;
}

/** Conversation du compte à poursuivre dans l'assistant (identifiant seulement), choisie
 * aujourd'hui ; un autre jour, l'assistant repart sur une nouvelle page. */
export function currentConversation(key: string, now = new Date()): string | null {
  const stored = readJson<StoredCurrent | null>("local", CURRENT_KEY, null);
  return stored && stored.key === key && sameDay(stored.at, now) ? stored.session_id : null;
}

export function setCurrentConversation(key: string, sessionId: string | null): void {
  if (sessionId) {
    const value: StoredCurrent = { key, session_id: sessionId, at: new Date().toISOString() };
    writeJson("local", CURRENT_KEY, value);
  } else removeKey("local", CURRENT_KEY);
}

/** À la connexion : la dernière conversation du compte si elle date d'aujourd'hui (une
 * conversation fermée par « Nouvelle conversation » n'est pas reprise). */
export async function todaysConversation(owner: Owner, now = new Date()): Promise<string | null> {
  const list = await owner.call<ConversationSummary[]>(`${owner.prefix}/conversations`);
  const activity = (c: ConversationSummary): string => c.last_at ?? c.created_at;
  const latest = list
    .filter((c) => c.status !== "close")
    .sort((a, b) => Date.parse(activity(b)) - Date.parse(activity(a)))[0];
  return latest && sameDay(activity(latest), now) ? latest.session_id : null;
}

/** Jeton de session pour une conversation du compte (nouvelle si ``sessionId`` est nul). */
export function openOwnedSession(owner: Owner, sessionId: string | null): Promise<SessionOut> {
  return sessionId
    ? owner.call<SessionOut>(
        `${owner.prefix}/conversations/${encodeURIComponent(sessionId)}/session`,
        { method: "POST" },
      )
    : owner.call<SessionOut>(`${owner.prefix}/sessions`, { method: "POST" });
}
