import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { describe, expect, it } from "vitest";

import App from "./App";
import { AuthProvider } from "./lib/auth";
import { ClientProvider } from "./lib/clientAuth";
import { writeJson } from "./lib/storage";
import { json, mockFetch } from "./test/fetchMock";

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AuthProvider>
        <ClientProvider>
          <App />
        </ClientProvider>
      </AuthProvider>
    </MemoryRouter>,
  );
}

function signInAdmin(): void {
  writeJson("session", "darijacare.staff", {
    username: "admin1",
    role: "admin",
    token: "jeton-admin",
    expiresAt: Date.now() + 15 * 60 * 1000,
  });
}

describe("App", () => {
  it("shows the customer space without « À propos », credits or project notice", () => {
    mockFetch({});
    renderAt("/");
    expect(screen.getAllByRole("heading", { name: "Assistant clientèle" })).toHaveLength(1);
    expect(screen.queryByText("À propos")).toBeNull();
    expect(screen.queryByRole("link", { name: "Crédits" })).toBeNull();
    expect(screen.queryByText(/Projet académique/)).toBeNull();
    expect(screen.queryByText(/fiches fictives/)).toBeNull();
    expect(screen.getAllByRole("link", { name: "S'inscrire" }).length).toBeGreaterThan(0);
    expect(screen.queryByRole("link", { name: "Suivi des demandes" })).toBeNull();
    expect(screen.queryByText(/Mode administrateur/)).toBeNull();
  });

  it("sends anonymous visitors of staff pages to the staff login", async () => {
    renderAt("/suivi");
    expect(
      await screen.findByRole("heading", { name: "Connexion du personnel" }),
    ).toBeInTheDocument();
  });

  it("logs the administrator in and lands on the dashboard", async () => {
    const calls = mockFetch({
      "POST /auth/login": () =>
        json({ access_token: "jeton-admin", token_type: "bearer", expires_in: 900, role: "admin" }),
      "GET /analytics/summary": () =>
        json({
          periode_jours: 30,
          messages: 12,
          escalades: 3,
          taux_escalade: 0.25,
          latence_ms: { p50: 1700, p95: 1900 },
          par_script: { arabic: 5, arabizi: 4, mixed: 3 },
          par_decision: { reponse_ancree: 9, escalade: 3 },
          top_intentions: [{ intent: "balance_check", messages: 4 }],
          feedback: { utile: 2 },
          modele: {
            version: "v5@8e694ecf",
            evaluation: { dataset: "test", f1_macro: 0.8948, ece: 0.0448 },
          },
        }),
      "GET /analytics/escalades": () =>
        json({ par_statut: { nouveau: 2, en_cours: 1 }, ouvertes_par_niveau: { critique: 1 } }),
      "GET /escalades": () => json([]),
    });
    const user = userEvent.setup();
    renderAt("/admin/connexion");
    await user.type(screen.getByLabelText("Identifiant"), "admin1");
    await user.type(screen.getByLabelText("Mot de passe"), "un-mot-de-passe-long");
    await user.click(screen.getByRole("button", { name: "Se connecter" }));
    expect(
      await screen.findByRole("heading", { name: "Tableau de bord" }, { timeout: 5000 }),
    ).toBeInTheDocument();
    expect(await screen.findByText("0,895")).toBeInTheDocument(); // F1 macro (test)
    expect(calls.find((c) => c.path.startsWith("/analytics/summary"))?.headers.authorization).toBe(
      "Bearer jeton-admin",
    );
    expect(screen.getByRole("link", { name: "Base et modèles" })).toBeInTheDocument();
    expect(screen.getAllByRole("link", { name: "Suivi des demandes" }).length).toBeGreaterThan(0);
    expect(screen.getByText(/Mode administrateur/)).toBeInTheDocument();
    expect(screen.queryByText(/pas en mode client/)).toBeNull();
  });

  it("sends an advisor to the customers' requests, without the advisor button", async () => {
    mockFetch({
      "POST /auth/login": () =>
        json({
          access_token: "jeton-c",
          token_type: "bearer",
          expires_in: 900,
          role: "conseiller",
        }),
      "GET /intents": () => json([]),
      "GET /escalades": () => json([]),
    });
    const user = userEvent.setup();
    renderAt("/admin/connexion");
    await user.type(screen.getByLabelText("Identifiant"), "conseiller1");
    await user.type(screen.getByLabelText("Mot de passe"), "un-mot-de-passe-long");
    await user.click(screen.getByRole("button", { name: "Se connecter" }));
    expect(
      await screen.findByRole("heading", { name: "Demandes des clients" }, { timeout: 5000 }),
    ).toBeInTheDocument();
    expect(screen.getByText(/Mode conseiller/)).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Tableau de bord" })).toBeNull();
    await user.click(screen.getByRole("link", { name: "Assistant" }));
    expect(await screen.findByText(/sans demande de conseiller/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Parler à un conseiller" })).toBeNull();
  });

  it("logs the administrator out when the API answers 401", async () => {
    signInAdmin();
    mockFetch({
      "GET /escalades": () => json({ detail: "Jeton invalide ou expiré." }, 401),
      "GET /intents": () => json([]),
    });
    renderAt("/suivi");
    expect(
      await screen.findByRole("heading", { name: "Connexion du personnel" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("Session expirée");
  });

  it("lists the conversations of the connected customer only", async () => {
    writeJson("local", "darijacare.client", {
      username: "salma",
      token: "jeton-compte",
      expiresAt: Date.now() + 3600 * 1000,
    });
    const calls = mockFetch({
      "GET /clients/me/conversations": () =>
        json([
          {
            session_id: "s-a",
            created_at: "2026-12-08T10:00:00Z",
            status: "ouverte",
            messages: 2,
            preview: "kifach nchouf solde dyali",
            last_at: "2026-12-08T10:05:00Z",
            owner: "salma",
            owner_kind: "client",
            case_number: null,
            escalation_status: null,
          },
        ]),
      "POST /clients/me/conversations/s-a/session": () =>
        json({ session_id: "s-a", session_token: "jeton-s-a", expires_in: 86400 }),
      "GET /sessions/s-a/messages": () => json({ items: [], total: 0, limit: 100, offset: 0 }),
      "GET /sessions/s-a/conseiller": () => json({ case: null, messages: [] }),
    });
    renderAt("/historique");
    expect(await screen.findByText("kifach nchouf solde dyali")).toBeInTheDocument();
    expect(await screen.findByText("Aucun message.")).toBeInTheDocument();
    expect(calls[0]?.headers.authorization).toBe("Bearer jeton-compte");
    expect(calls.at(-1)?.headers.authorization).toBe("Bearer jeton-s-a");
    expect(screen.queryByRole("button", { name: "Réinitialiser la session" })).toBeNull();
    expect(screen.getByText("salma", { selector: "span" })).toBeInTheDocument();
  });
});
