import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { describe, expect, it } from "vitest";

import type { AdvisorThread, MessageOut } from "../api/types";
import { AuthProvider } from "../lib/auth";
import { ClientProvider } from "../lib/clientAuth";
import { writeJson } from "../lib/storage";
import { listSessions, saveSession, updateSession } from "../lib/sessions";
import { answerEvents, json, mockFetch, sse } from "../test/fetchMock";
import ChatPage from "./ChatPage";

function renderChat() {
  return render(
    <MemoryRouter>
      <AuthProvider>
        <ClientProvider>
          <ChatPage />
        </ClientProvider>
      </AuthProvider>
    </MemoryRouter>,
  );
}

const DAY = 24 * 3600 * 1000;

function message(id: string, text: string): MessageOut {
  return {
    id,
    turn: 1,
    created_at: new Date().toISOString(),
    text,
    script: "arabizi",
    intent: "balance_check",
    category: null,
    product: null,
    urgency: 0,
    needs_human: false,
    confidence: 0.9,
    decision_rule: 5,
    decision_action: "repondre",
    reply: `Réponse à ${text}`,
    sources: [],
    fiche_id: null,
  };
}

function summary(session_id: string, last: Date) {
  return {
    session_id,
    created_at: new Date(last.getTime() - 60_000).toISOString(),
    status: "ouverte",
    messages: 1,
    preview: "solde",
    last_at: last.toISOString(),
    owner: "salma",
    owner_kind: "client",
    case_number: null,
    escalation_status: null,
  };
}

function loginAs(username: string) {
  writeJson("local", "darijacare.client", {
    username,
    token: "jeton-compte",
    expiresAt: Date.now() + 3600 * 1000,
  });
}

describe("ChatPage", () => {
  it("streams the reply with its sources, without the NLU analysis, and saves the session", async () => {
    const calls = mockFetch({ "POST /chat": () => sse(answerEvents()) });
    const user = userEvent.setup();
    renderChat();
    await user.type(screen.getByLabelText("Votre message"), "solde dyali 0612345678{Enter}");

    const reply = await screen.findByLabelText("Réponse de l'assistant");
    await within(reply).findByText(/Chouf solde\./);
    expect(within(reply).getByText("Réponse automatique")).toBeInTheDocument();
    expect(within(reply).queryByText(/Confiance/)).toBeNull();
    expect(within(reply).getByText("KB-balance_check · v1")).toBeInTheDocument();
    expect(within(reply).getByText("Nchouf solde")).toBeInTheDocument();
    expect(within(reply).getByRole("button", { name: "Utile" })).toBeInTheDocument();

    expect(screen.queryByRole("complementary", { name: "Analyse NLU" })).toBeNull();
    expect(screen.queryByRole("button", { name: /analyse/ })).toBeNull();

    expect(calls[0]).toMatchObject({
      method: "POST",
      path: "/chat",
      body: { text: "solde dyali 0612345678", request_human: false },
    });
    expect(calls[0]?.headers.authorization).toBeUndefined();
    expect(listSessions()[0]).toMatchObject({ session_id: "s-1", token: "jeton-session-1" });
  });

  it("sends the session token on the next message and the advisor request flag", async () => {
    const calls = mockFetch({ "POST /chat": () => sse(answerEvents()) });
    const user = userEvent.setup();
    renderChat();
    await user.type(screen.getByLabelText("Votre message"), "solde dyali{Enter}");
    await screen.findByText("KB-balance_check · v1");
    await user.click(screen.getByRole("button", { name: "Parler à un conseiller" }));
    await screen.findAllByText("KB-balance_check · v1");
    const chats = calls.filter((c) => c.path === "/chat");
    expect(chats[1]).toMatchObject({
      body: { text: "bghit nhder m3a chi conseiller", request_human: true },
    });
    expect(chats[1]?.headers.authorization).toBe("Bearer jeton-session-1");
  });

  it("talks to the advisor once a case is open, even without an account", async () => {
    const thread: AdvisorThread = {
      case: {
        case_number: "DC-0A1B2C3D",
        status: "en_cours",
        advisor: "conseiller1",
        created_at: "2026-12-10T10:00:00Z",
        taken_at: "2026-12-10T10:01:00Z",
        closed_at: null,
      },
      messages: [
        {
          id: "x-1",
          author: "conseiller",
          text: "Salam, ana m3ak.",
          created_at: "2026-12-10T10:02:00Z",
          advisor: "conseiller1",
        },
      ],
    };
    const calls = mockFetch({
      "POST /chat": () => sse(answerEvents()),
      "GET /sessions/s-1/conseiller": () => json(thread),
      "POST /sessions/s-1/conseiller": (call) => {
        const sent = {
          id: "x-2",
          author: "client" as const,
          text: (call.body as { text: string }).text,
          created_at: "2026-12-10T10:03:00Z",
          advisor: null,
        };
        thread.messages.push(sent);
        return json(sent, 201);
      },
    });
    const user = userEvent.setup();
    renderChat();
    await user.type(screen.getByLabelText("Votre message"), "solde dyali{Enter}");
    expect(await screen.findByText("Salam, ana m3ak.")).toBeInTheDocument();
    expect(screen.getByText("Pris en charge par conseiller1.")).toBeInTheDocument();
    await user.type(screen.getByLabelText("Message au conseiller"), "ok{Enter}");
    expect(await screen.findByText("ok")).toBeInTheDocument();
    const sent = calls.find((c) => c.method === "POST" && c.path === "/sessions/s-1/conseiller");
    expect(sent?.body).toEqual({ text: "ok" });
    expect(sent?.headers.authorization).toBe("Bearer jeton-session-1");
  });

  it("renders a hostile reply as text, never as HTML", async () => {
    mockFetch({ "POST /chat": () => sse(answerEvents('<img src="x" onerror="alert(1)"> salam')) });
    const user = userEvent.setup();
    const { container } = renderChat();
    await user.type(screen.getByLabelText("Votre message"), "solde dyali{Enter}");
    await screen.findByText(/<img src="x" onerror="alert\(1\)"> salam/);
    expect(container.querySelector("img")).toBeNull();
  });

  it("shows API errors", async () => {
    mockFetch({
      "POST /chat": () => json({ detail: "Trop de requêtes, réessayez dans un instant." }, 429),
    });
    const user = userEvent.setup();
    renderChat();
    await user.type(screen.getByLabelText("Votre message"), "solde dyali{Enter}");
    expect(await screen.findByRole("alert")).toHaveTextContent("Trop de requêtes");
  });

  it("refuses to send fewer than 4 characters", async () => {
    const calls = mockFetch({});
    const user = userEvent.setup();
    renderChat();
    await user.type(screen.getByLabelText("Votre message"), "ok{Enter}");
    expect(screen.getByText("4 caractères minimum.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Envoyer" })).toBeDisabled();
    expect(calls).toHaveLength(0);
  });

  it("starts from a clickable example in the customer's script", async () => {
    const calls = mockFetch({ "POST /chat": () => sse(answerEvents()) });
    const user = userEvent.setup();
    renderChat();
    await user.click(screen.getByRole("button", { name: /الكونيكسيون مقطوعة/ }));
    await screen.findByText("KB-balance_check · v1");
    expect(calls[0]?.body).toMatchObject({ text: "الكونيكسيون مقطوعة من البارح ف الدار" });
  });

  it("keeps the conversation with the customer account", async () => {
    writeJson("local", "darijacare.client", {
      username: "salma",
      token: "jeton-compte",
      expiresAt: Date.now() + 3600 * 1000,
    });
    const calls = mockFetch({
      "POST /clients/me/sessions": () =>
        json({ session_id: "s-compte", session_token: "jeton-s-compte", expires_in: 86400 }),
      "POST /chat": () => sse(answerEvents()),
    });
    const user = userEvent.setup();
    renderChat();
    await user.type(screen.getByLabelText("Votre message"), "solde dyali{Enter}");
    await screen.findByText("KB-balance_check · v1");
    const posts = calls.filter((c) => c.method === "POST");
    expect(posts[0]).toMatchObject({ method: "POST", path: "/clients/me/sessions" });
    expect(posts[0]?.headers.authorization).toBe("Bearer jeton-compte");
    expect(posts[1]?.headers.authorization).toBe("Bearer jeton-s-compte");
    expect(listSessions()).toHaveLength(0); // nothing in the anonymous browser history
  });

  it("shows the account's last conversation again when the customer logs back in the same day", async () => {
    loginAs("salma");
    mockFetch({
      "GET /clients/me/conversations": () =>
        json([summary("s-hier", new Date(Date.now() - 2 * DAY)), summary("s-jour", new Date())]),
      "POST /clients/me/conversations/s-jour/session": () =>
        json({ session_id: "s-jour", session_token: "jeton-jour", expires_in: 86400 }),
      "GET /sessions/s-jour/messages": () =>
        json({ items: [message("m-1", "solde dyal lyoum")], total: 1, limit: 100, offset: 0 }),
      "GET /sessions/s-jour/conseiller": () => json({ case: null, messages: [] }),
    });
    renderChat();
    expect(await screen.findByText("solde dyal lyoum")).toBeInTheDocument();
    expect(screen.getByText("Réponse à solde dyal lyoum")).toBeInTheDocument();
  });

  it("opens a new page when the account's last conversation is from another day", async () => {
    loginAs("salma");
    const calls = mockFetch({
      "GET /clients/me/conversations": () =>
        json([summary("s-hier", new Date(Date.now() - DAY - 3600_000))]),
    });
    renderChat();
    await screen.findByLabelText("Votre message");
    await new Promise((r) => setTimeout(r, 50));
    expect(calls.map((c) => c.path)).toEqual(["/clients/me/conversations"]);
    expect(screen.queryByText(/Réponse à/)).toBeNull();
  });

  it("does not resume an anonymous session used on another day", async () => {
    saveSession("s-anon", "jeton-anon", 86400, "solde");
    updateSession("s-anon", { last_at: new Date(Date.now() - DAY - 3600_000).toISOString() });
    const calls = mockFetch({});
    renderChat();
    await screen.findByLabelText("Votre message");
    await new Promise((r) => setTimeout(r, 50));
    expect(calls).toHaveLength(0);
  });

  it("resumes an anonymous session used today", async () => {
    saveSession("s-anon", "jeton-anon", 86400, "solde");
    mockFetch({
      "GET /sessions/s-anon/messages": () =>
        json({ items: [message("m-2", "salam lyoum")], total: 1, limit: 100, offset: 0 }),
      "GET /sessions/s-anon/conseiller": () => json({ case: null, messages: [] }),
    });
    renderChat();
    expect(await screen.findByText("salam lyoum")).toBeInTheDocument();
  });
});
