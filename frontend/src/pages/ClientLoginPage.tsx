// Connexion du client : son compte garde ses conversations.
import { useState } from "react";
import { Link, useNavigate } from "react-router";

import { ApiError } from "../api/client";
import AuthShell from "../components/AuthShell";
import { useClient } from "../lib/clientAuth";
import { useTitle } from "../lib/useTitle";

export default function ClientLoginPage() {
  useTitle("Connexion");
  const { client, login, notice } = useClient();
  const navigate = useNavigate();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (client) {
    return (
      <div className="carte mx-auto max-w-md p-6">
        <h1 className="titre-page">Connecté</h1>
        <p className="mt-2">
          Vous êtes connecté en tant que <strong>{client.username}</strong>.
        </p>
        <Link to="/" className="bouton-principal mt-4">
          Aller à l'assistant
        </Link>
      </div>
    );
  }

  async function submit(event: React.FormEvent): Promise<void> {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await login(username.trim(), password);
      navigate("/", { replace: true });
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Connexion impossible.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthShell>
      <h1 className="titre-page">Connexion</h1>
      <p className="mt-1 text-sm text-texte-2">
        Connectez-vous pour retrouver vos conversations avec l'assistant.
      </p>
      {notice && (
        <p className="mt-3 rounded-bouton bg-[#FFF7D6] p-3 text-sm text-[#7A4B00]" role="status">
          {notice}
        </p>
      )}
      <form className="mt-4 space-y-4" onSubmit={(event) => void submit(event)}>
        <div>
          <label htmlFor="client-identifiant" className="block text-sm font-semibold">
            Identifiant
          </label>
          <input
            id="client-identifiant"
            className="champ mt-1"
            dir="ltr"
            autoComplete="username"
            required
            value={username}
            onChange={(event) => setUsername(event.target.value)}
          />
        </div>
        <div>
          <label htmlFor="client-mot-de-passe" className="block text-sm font-semibold">
            Mot de passe
          </label>
          <input
            id="client-mot-de-passe"
            type="password"
            className="champ mt-1"
            dir="ltr"
            autoComplete="current-password"
            required
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
        </div>
        {error && (
          <p className="text-sm text-[#9B1C1C]" role="alert">
            {error}
          </p>
        )}
        <button type="submit" className="bouton-principal w-full" disabled={busy}>
          {busy ? "Connexion…" : "Se connecter"}
        </button>
      </form>
      <p className="mt-5 text-center text-sm text-texte-2">Pas encore de compte ?</p>
      <Link to="/inscription" className="bouton-secondaire mt-2 w-full">
        Créer un compte
      </Link>
      <p className="mt-6 text-center text-xs text-texte-2">
        <Link to="/admin/connexion" className="underline hover:text-vif">
          Accès personnel (administrateur, conseiller)
        </Link>
      </p>
    </AuthShell>
  );
}
