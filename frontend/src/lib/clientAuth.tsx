// Compte client : créé par le client lui-même, il garde ses conversations. Le jeton de
// compte (24 h) ne lit jamais les messages directement : il liste les conversations du
// compte et ouvre un jeton de session pour l'une d'elles (ou pour une nouvelle).
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

import { api, ApiError, type RequestOptions } from "../api/client";
import type { ClientTokenOut, SessionOut } from "../api/types";
import { readJson, removeKey, writeJson } from "./storage";

export interface ClientUser {
  username: string;
  token: string;
  expiresAt: number;
}

interface ClientAuthState {
  client: ClientUser | null;
  notice: string | null;
  login: (username: string, password: string) => Promise<ClientUser>;
  register: (username: string, password: string) => Promise<ClientUser>;
  logout: (reason?: string) => void;
}

const KEY = "darijacare.client";
const CURRENT_KEY = "darijacare.client.conversation";
export const CLIENT_EXPIRED = "Votre connexion a expiré : reconnectez-vous.";

const ClientContext = createContext<ClientAuthState | null>(null);

function storedClient(): ClientUser | null {
  const user = readJson<ClientUser | null>("local", KEY, null);
  return user && user.expiresAt > Date.now() ? user : null;
}

function toUser(out: ClientTokenOut): ClientUser {
  return {
    username: out.username,
    token: out.access_token,
    expiresAt: Date.now() + out.expires_in * 1000,
  };
}

export function ClientProvider({ children }: { children: ReactNode }) {
  const [client, setClient] = useState<ClientUser | null>(storedClient);
  const [notice, setNotice] = useState<string | null>(null);

  const logout = useCallback((reason?: string) => {
    removeKey("local", KEY);
    removeKey("local", CURRENT_KEY);
    setClient(null);
    setNotice(reason ?? null);
  }, []);

  const signIn = useCallback(async (path: string, username: string, password: string) => {
    const out = await api<ClientTokenOut>(path, {
      method: "POST",
      body: { username, password },
    });
    const next = toUser(out);
    removeKey("local", CURRENT_KEY);
    writeJson("local", KEY, next);
    setClient(next);
    setNotice(null);
    return next;
  }, []);

  const login = useCallback(
    (username: string, password: string) => signIn("/clients/login", username, password),
    [signIn],
  );
  const register = useCallback(
    (username: string, password: string) => signIn("/clients/register", username, password),
    [signIn],
  );

  useEffect(() => {
    if (!client) return undefined;
    const timer = window.setTimeout(
      () => logout(CLIENT_EXPIRED),
      Math.max(0, client.expiresAt - Date.now()),
    );
    return () => window.clearTimeout(timer);
  }, [client, logout]);

  const value = useMemo(
    () => ({ client, notice, login, register, logout }),
    [client, notice, login, register, logout],
  );
  return <ClientContext.Provider value={value}>{children}</ClientContext.Provider>;
}

export function useClient(): ClientAuthState {
  const context = useContext(ClientContext);
  if (!context) throw new Error("useClient doit être utilisé dans ClientProvider");
  return context;
}

/** Appels avec le jeton du compte client ; un 401 déconnecte le compte. */
export function useClientApi(): <T>(path: string, options?: RequestOptions) => Promise<T> {
  const { client, logout } = useClient();
  return useCallback(
    async <T,>(path: string, options: RequestOptions = {}): Promise<T> => {
      try {
        return await api<T>(path, { ...options, token: client?.token });
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) logout(CLIENT_EXPIRED);
        throw error;
      }
    },
    [client, logout],
  );
}

/** Conversation du compte à poursuivre dans l'assistant (identifiant seulement). */
export function currentClientConversation(username: string): string | null {
  const stored = readJson<{ username: string; session_id: string } | null>(
    "local",
    CURRENT_KEY,
    null,
  );
  return stored && stored.username === username ? stored.session_id : null;
}

export function setCurrentClientConversation(username: string, sessionId: string | null): void {
  if (sessionId) writeJson("local", CURRENT_KEY, { username, session_id: sessionId });
  else removeKey("local", CURRENT_KEY);
}

/** Jeton de session pour une conversation du compte (nouvelle si ``sessionId`` est nul). */
export function openClientSession(
  call: <T>(path: string, options?: RequestOptions) => Promise<T>,
  sessionId: string | null,
): Promise<SessionOut> {
  return sessionId
    ? call<SessionOut>(`/clients/me/conversations/${encodeURIComponent(sessionId)}/session`, {
        method: "POST",
      })
    : call<SessionOut>("/clients/me/sessions", { method: "POST" });
}
