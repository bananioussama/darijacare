import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router";
import { describe, expect, it } from "vitest";

import { AuthProvider } from "../lib/auth";
import { ClientProvider } from "../lib/clientAuth";
import { readJson } from "../lib/storage";
import { json, mockFetch } from "../test/fetchMock";
import ClientLoginPage from "./ClientLoginPage";
import RegisterPage from "./RegisterPage";

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AuthProvider>
        <ClientProvider>
          <Routes>
            <Route path="/" element={<p>Accueil assistant</p>} />
            <Route path="/inscription" element={<RegisterPage />} />
            <Route path="/connexion" element={<ClientLoginPage />} />
          </Routes>
        </ClientProvider>
      </AuthProvider>
    </MemoryRouter>,
  );
}

const TOKEN = { access_token: "jeton-compte", token_type: "bearer", expires_in: 86400 };

describe("Compte client", () => {
  it("creates an account and opens the assistant", async () => {
    const calls = mockFetch({
      "POST /clients/register": () => json({ ...TOKEN, username: "salma" }, 201),
    });
    const user = userEvent.setup();
    renderAt("/inscription");
    expect(screen.queryByLabelText(/Rôle/)).toBeNull();
    await user.type(screen.getByLabelText("Identifiant"), "salma");
    await user.type(screen.getByLabelText(/Mot de passe \(8/), "motdepasse1");
    await user.type(screen.getByLabelText("Confirmer le mot de passe"), "motdepasse1");
    await user.click(screen.getByRole("button", { name: "Créer mon compte" }));
    expect(await screen.findByText("Accueil assistant")).toBeInTheDocument();
    expect(calls[0]?.body).toEqual({ username: "salma", password: "motdepasse1" });
    expect(readJson("local", "darijacare.client", null)).toMatchObject({
      username: "salma",
      token: "jeton-compte",
    });
  });

  it("checks the confirmation and shows the API's reason", async () => {
    mockFetch({
      "POST /clients/register": () => json({ detail: "Identifiant déjà utilisé." }, 409),
    });
    const user = userEvent.setup();
    renderAt("/inscription");
    await user.type(screen.getByLabelText("Identifiant"), "salma");
    await user.type(screen.getByLabelText(/Mot de passe \(8/), "motdepasse1");
    await user.type(screen.getByLabelText("Confirmer le mot de passe"), "autre-chose");
    await user.click(screen.getByRole("button", { name: "Créer mon compte" }));
    expect(screen.getByRole("alert")).toHaveTextContent("ne correspondent pas");
    await user.clear(screen.getByLabelText("Confirmer le mot de passe"));
    await user.type(screen.getByLabelText("Confirmer le mot de passe"), "motdepasse1");
    await user.click(screen.getByRole("button", { name: "Créer mon compte" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Identifiant déjà utilisé.");
  });

  it("logs a customer in, with a link to the staff space", async () => {
    mockFetch({ "POST /clients/login": () => json({ ...TOKEN, username: "salma" }) });
    const user = userEvent.setup();
    renderAt("/connexion");
    expect(
      screen.getByRole("link", { name: "Accès personnel (administrateur, conseiller)" }),
    ).toHaveAttribute("href", "/admin/connexion");
    await user.type(screen.getByLabelText("Identifiant"), "salma");
    await user.type(screen.getByLabelText("Mot de passe"), "motdepasse1");
    await user.click(screen.getByRole("button", { name: "Se connecter" }));
    expect(await screen.findByText("Accueil assistant")).toBeInTheDocument();
  });
});
